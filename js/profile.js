/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — PROFILE, MASTERY & FRIENDS ENGINE (Part 6/8)
 * ============================================================================
 * - 100% RAM-only state (zero localStorage, zero sessionStorage, zero cookies)
 * - Zero innerHTML (100% safe DOM node creation via PortalUtils.el)
 * - Name-only profile creation/access (zero email, zero verification)
 * - Dynamic Mastery Progress Bars synced to live Google Sheets Question Bank
 * - Collapsible NEET 2027 83-Chapter Directory Tree:
 *     * 3-Stage Revision Sections: Wrong ( Revision 1 ), Weak ( Revision 2 ),
 *       Last Before Correct ( Revision 3 ) with live counts in front of names
 *     * Permanent Fixed Chapter Tests
 *     * Complete Preserved Chapter Attempt History & PDF Scorecards
 * - Friends Comparison Leaderboard + Read-Only Full Friend Profile Inspector
 * ============================================================================
 */

'use strict';

(function (global) {
  const U = global.PortalUtils;
  const API = global.PortalAPI;
  const SYL = global.NEET_SYLLABUS;

  // --------------------------------------------------------------------------
  // 1. IN-RAM PROFILE STATE (ZERO DEVICE STORAGE)
  // --------------------------------------------------------------------------
  const state = {
    initialized: false,
    activeTab: 'chapters',          // 'chapters' | 'friends' | 'history'

    // Active signed-in student's own profile (strictly RAM)
    ownProfileId: '',
    ownData: null,                  // Full profileGet/profileEnter response

    // When inspecting Friend Y from the leaderboard (read-only)
    viewingFriendId: '',
    viewingFriendData: null,

    // Cached public catalog (chapters bank counts & permanent fixed sets)
    catalog: {
      totalBankQuestions: 0,
      subjectTotals: { Physics: 0, Chemistry: 0, Biology: 0 },
      chaptersById: {},
      fixedSetsByChapter: {}
    },

    // Collapsible directory tree state
    expandedSubjects: {
      Physics: true,
      Chemistry: true,
      Biology: true
    },
    expandedChapters: {},           // { [chapterId]: true }

    // Friend autocomplete debounce state
    friendSearchTimerId: null,
    friendSearchSeq: 0,
    selectedFriendCandidate: null
  };

  // --------------------------------------------------------------------------
  // 2. ACTIVE DATA & TOP-BAR HELPERS
  // --------------------------------------------------------------------------
  function isViewingFriend() {
    return Boolean(state.viewingFriendId && state.viewingFriendData);
  }

  function getDisplayedData() {
    return isViewingFriend() ? state.viewingFriendData : state.ownData;
  }

  function updateTopBarProfileLabel() {
    const labelEl = U.byId('top-profile-label');
    if (!labelEl) return;

    if (state.ownData && state.ownData.profile && state.ownData.profile.profileName) {
      const name = state.ownData.profile.profileName;
      labelEl.textContent = name.length > 18 ? (name.slice(0, 17) + '...') : name;
    } else {
      labelEl.textContent = 'Profile';
    }
  }

  function updateCatalogCache(catalogData) {
    if (!catalogData || typeof catalogData !== 'object') return;

    const chaptersById = {};
    (catalogData.chapters || []).forEach(function (ch) {
      chaptersById[ch.chapterId] = ch;
    });

    const fixedSetsByChapter = {};
    (catalogData.fixedSets || []).forEach(function (fs) {
      if (!fixedSetsByChapter[fs.chapterId]) {
        fixedSetsByChapter[fs.chapterId] = [];
      }
      fixedSetsByChapter[fs.chapterId].push(fs);
    });

    Object.keys(fixedSetsByChapter).forEach(function (cid) {
      fixedSetsByChapter[cid].sort(function (a, b) {
        return Number(a.setOrder || 0) - Number(b.setOrder || 0);
      });
    });

    state.catalog = {
      totalBankQuestions: Number(catalogData.totalBankQuestions || 0),
      subjectTotals: catalogData.subjectTotals || { Physics: 0, Chemistry: 0, Biology: 0 },
      chaptersById: chaptersById,
      fixedSetsByChapter: fixedSetsByChapter
    };
  }

  async function ensureCatalogLoaded(forceRefresh) {
    const hasChapters = Object.keys(state.catalog.chaptersById).length > 0;
    if (hasChapters && !forceRefresh) return;
    if (!API.isConfigured()) return;

    try {
      const res = await API.getPublicCatalog();
      updateCatalogCache(res);
    } catch (e) {
      // Non-fatal fallback; static 83-chapter catalog from NEET_SYLLABUS still renders
    }
  }

  /**
   * Called by home.js / cbt.js when a student starts or resumes a test directly
   * so their active RAM profile stays synced with the top bar.
   */
  function setActiveProfileSummary(profileId, profileName, age, targetExam) {
    const pid = String(profileId || '').trim();
    const pname = String(profileName || '').trim();
    if (!pid || !pname) return;

    state.ownProfileId = pid;
    if (!state.ownData || !state.ownData.profile || state.ownData.profile.profileId !== pid) {
      state.ownData = {
        profile: {
          profileId: pid,
          profileName: pname,
          age: Number(age || 0),
          targetExam: String(targetExam || ''),
          friends: [],
          totalMasteredCount: 0,
          totalTestsTaken: 0,
          overallAccuracy: 0
        },
        masterySummary: null,
        chapterMastery: {},
        fixedSetProgress: {},
        submissions: [],
        leaderboard: []
      };
    } else {
      state.ownData.profile.profileName = pname;
      if (Number(age) > 0) state.ownData.profile.age = Number(age);
      if (targetExam) state.ownData.profile.targetExam = String(targetExam);
    }

    updateTopBarProfileLabel();
  }

  function getActiveProfile() {
    if (!state.ownData || !state.ownData.profile) return null;
    return Object.assign({}, state.ownData.profile);
  }

  // --------------------------------------------------------------------------
  // 3. OPEN PROFILE VIEW & PROFILE ENTRY (NAME-ONLY, ZERO VERIFICATION)
  // --------------------------------------------------------------------------
  async function open(options) {
    const opts = options || {};
    U.switchView('view-profile');

    if (opts.expandChapterId) {
      state.expandedChapters[opts.expandChapterId] = true;
      const chObj = SYL ? SYL.getChapterById(opts.expandChapterId) : null;
      if (chObj) state.expandedSubjects[chObj.subject] = true;
    }

    if (opts.tab && ['chapters', 'friends', 'history'].indexOf(opts.tab) !== -1) {
      state.activeTab = opts.tab;
    }

    // If explicitly opening a friend's profile
    if (opts.friendProfileId && state.ownProfileId && opts.friendProfileId !== state.ownProfileId) {
      await openFriendProfile(opts.friendProfileId);
      return;
    }

    // Clear friend view when returning to own profile
    if (!opts.keepFriendView) {
      state.viewingFriendId = '';
      state.viewingFriendData = null;
    }

    if (!state.ownProfileId) {
      showProfileEntryCard();
      return;
    }

    // If we only have summary info (from starting a test on Homepage) or refresh requested, fetch full data
    const needsFetch = Boolean(opts.refresh) || !state.ownData || !state.ownData.masterySummary;
    if (needsFetch) {
      await refreshDisplayedProfile(false);
    } else {
      await ensureCatalogLoaded(false);
      showProfileWorkspace();
      renderFullProfileUI();
    }
  }

  function showProfileEntryCard() {
    U.byId('profile-entry-box').classList.remove('hidden');
    U.byId('profile-workspace').classList.add('hidden');
    U.byId('btn-profile-switch').classList.add('hidden');

    const errBox = U.byId('profile-entry-error');
    if (errBox) {
      errBox.textContent = '';
      errBox.classList.add('hidden');
    }

    const nameInput = U.byId('input-profile-name');
    if (nameInput) nameInput.focus();
  }

  function showProfileWorkspace() {
    U.byId('profile-entry-box').classList.add('hidden');
    U.byId('profile-workspace').classList.remove('hidden');
    U.byId('btn-profile-switch').classList.remove('hidden');
  }

  async function handleProfileEnterSubmit(ev) {
    ev.preventDefault();
    const errBox = U.byId('profile-entry-error');
    errBox.textContent = '';
    errBox.classList.add('hidden');

    const nameVal = String(U.byId('input-profile-name').value || '').replace(/\s+/g, ' ').trim();
    const ageRaw = String(U.byId('input-profile-age').value || '').trim();
    const ageVal = ageRaw ? Number(ageRaw) : 0;
    const examSel = String(U.byId('select-profile-exam').value || '').trim();
    const examOther = String(U.byId('input-profile-exam-other').value || '').replace(/\s+/g, ' ').trim();

    if (nameVal.length < 2 || nameVal.length > 80) {
      errBox.textContent = 'Please enter your name (2 to 80 characters).';
      errBox.classList.remove('hidden');
      U.byId('input-profile-name').focus();
      return;
    }

    if (ageRaw && (!Number.isInteger(ageVal) || ageVal < 10 || ageVal > 99)) {
      errBox.textContent = 'Age must be a whole number between 10 and 99.';
      errBox.classList.remove('hidden');
      U.byId('input-profile-age').focus();
      return;
    }

    let finalExam = examSel;
    if (examSel === 'OTHER') {
      finalExam = examOther;
    }

    if (!API.isConfigured()) {
      errBox.textContent = 'Backend URL is not configured in js/config.js yet.';
      errBox.classList.remove('hidden');
      return;
    }

    const submitBtn = U.byId('btn-profile-enter');
    if (submitBtn) submitBtn.disabled = true;
    U.showLoader('Opening your student profile...');

    try {
      await ensureCatalogLoaded(true);
      const res = await API.profileEnter(nameVal, ageVal || '', finalExam);
      U.hideLoader();

      state.ownProfileId = res.profile.profileId;
      state.ownData = res;
      state.viewingFriendId = '';
      state.viewingFriendData = null;

      updateTopBarProfileLabel();
      showProfileWorkspace();
      renderFullProfileUI();

      U.toast(
        res.created
          ? ('Profile created for ' + res.profile.profileName + '.')
          : ('Welcome back, ' + res.profile.profileName + '.'),
        'success',
        3200
      );
    } catch (err) {
      U.hideLoader();
      errBox.textContent = (err && err.message) || 'Could not open profile. Please try again.';
      errBox.classList.remove('hidden');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  function handleSwitchProfileClick() {
    state.ownProfileId = '';
    state.ownData = null;
    state.viewingFriendId = '';
    state.viewingFriendData = null;
    state.selectedFriendCandidate = null;
    updateTopBarProfileLabel();

    const form = U.byId('form-profile-enter');
    if (form) form.reset();
    U.byId('group-profile-exam-other').classList.add('hidden');
    showProfileEntryCard();
    U.toast('Profile cleared from browser RAM. Enter any name to open another profile.', 'info', 2800);
  }

  async function refreshDisplayedProfile(showToastMsg) {
    const targetId = isViewingFriend() ? state.viewingFriendId : state.ownProfileId;
    if (!targetId) {
      showProfileEntryCard();
      return;
    }

    U.showLoader('Syncing profile & live Question Bank mastery...');
    try {
      await ensureCatalogLoaded(true);
      const res = await API.profileGet({ profileId: targetId });
      U.hideLoader();

      if (isViewingFriend()) {
        state.viewingFriendData = res;
      } else {
        state.ownData = res;
        updateTopBarProfileLabel();
      }

      showProfileWorkspace();
      renderFullProfileUI();

      if (showToastMsg) {
        U.toast('Profile synced with server.', 'success', 2200);
      }
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not refresh profile.', 'error', 4500);
    }
  }

  // --------------------------------------------------------------------------
  // 4. EDIT OWN METADATA (AGE / TARGET EXAM)
  // --------------------------------------------------------------------------
  function openEditMetaForm() {
    if (isViewingFriend() || !state.ownData || !state.ownData.profile) return;
    const prof = state.ownData.profile;
    U.byId('input-prof-edit-age').value = prof.age ? String(prof.age) : '';
    U.byId('input-prof-edit-exam').value = prof.targetExam || '';
    U.byId('form-prof-edit-meta').classList.remove('hidden');
  }

  function closeEditMetaForm() {
    U.byId('form-prof-edit-meta').classList.add('hidden');
  }

  async function handleSaveMetaSubmit(ev) {
    ev.preventDefault();
    if (isViewingFriend() || !state.ownProfileId) return;

    const ageRaw = String(U.byId('input-prof-edit-age').value || '').trim();
    const ageVal = ageRaw ? Number(ageRaw) : 0;
    const examVal = String(U.byId('input-prof-edit-exam').value || '').replace(/\s+/g, ' ').trim();

    if (ageRaw && (!Number.isInteger(ageVal) || ageVal < 10 || ageVal > 99)) {
      U.toast('Age must be a whole number between 10 and 99.', 'error', 3200);
      return;
    }

    U.showLoader('Updating profile details...');
    try {
      const res = await API.profileUpdateMeta(state.ownProfileId, ageVal || '', examVal);
      U.hideLoader();
      state.ownData = res;
      closeEditMetaForm();
      renderFullProfileUI();
      U.toast('Profile details saved.', 'success', 2400);
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not update profile details.', 'error', 4000);
    }
  }

  // --------------------------------------------------------------------------
  // 5. FULL PROFILE RENDERING (IDENTITY, MASTERY BARS, TABS)
  // --------------------------------------------------------------------------
  function switchProfileTab(tabName) {
    state.activeTab = tabName;

    const tabsWrap = U.byId('profile-nav-tabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('.admin-tab').forEach(function (btn) {
        const isActive = btn.dataset.profTab === tabName;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }

    U.byId('prof-panel-chapters').classList.toggle('hidden', tabName !== 'chapters');
    U.byId('prof-panel-friends').classList.toggle('hidden', tabName !== 'friends');
    U.byId('prof-panel-history').classList.toggle('hidden', tabName !== 'history');

    if (tabName === 'chapters') {
      renderChapterDirectoryTree();
    } else if (tabName === 'friends') {
      renderFriendsLeaderboard();
    } else if (tabName === 'history') {
      populateHistoryChapterFilter();
      renderAllHistoryTable();
    }
  }

  function renderFullProfileUI() {
    const data = getDisplayedData();
    if (!data || !data.profile) return;

    const prof = data.profile;
    const ms = data.masterySummary || {
      totalMastered: 0,
      totalBankQuestions: state.catalog.totalBankQuestions || 0,
      overallPercent: 0,
      chaptersFullyMastered: 0,
      subjectMastered: { Physics: 0, Chemistry: 0, Biology: 0 },
      subjectTotals: state.catalog.subjectTotals || { Physics: 0, Chemistry: 0, Biology: 0 },
      revisionTotals: { wrong: 0, weak: 0, last: 0 }
    };

    const readOnlyFriend = isViewingFriend();

    // Friend viewing banner & edit permissions
    const friendBanner = U.byId('profile-friend-banner');
    if (friendBanner) {
      friendBanner.classList.toggle('hidden', !readOnlyFriend);
      if (readOnlyFriend) {
        U.byId('profile-friend-banner-title').textContent = 'Viewing ' + prof.profileName + '\'s Profile';
      }
    }

    U.byId('btn-prof-edit-meta').classList.toggle('hidden', readOnlyFriend);
    U.byId('prof-add-friend-card').classList.toggle('hidden', readOnlyFriend);
    if (readOnlyFriend) closeEditMetaForm();

    // Identity header
    U.byId('prof-display-name').textContent = prof.profileName || '--';
    const metaParts = [];
    if (prof.age) metaParts.push('Age: ' + prof.age);
    if (prof.targetExam) metaParts.push('Target: ' + prof.targetExam);
    if (prof.createdAtIST) metaParts.push('Joined: ' + prof.createdAtIST);
    U.byId('prof-display-meta').textContent = metaParts.length > 0 ? metaParts.join(' • ') : 'NEET Practice Profile';

    // Overall Dynamic Mastery Progress Bar (Reads live total from Google Sheets)
    const totalBank = Number(ms.totalBankQuestions || 0);
    const totalMastered = Number(ms.totalMastered || 0);
    const overallPct = totalBank > 0
      ? Math.min(100, Math.round((totalMastered / totalBank) * 10000) / 100)
      : 0;

    U.byId('prof-mastery-fraction').textContent =
      U.formatNumber(totalMastered) + ' / ' + U.formatNumber(totalBank) + ' Questions Mastered';
    U.byId('prof-mastery-percent').textContent = overallPct + '%';

    const barEl = U.byId('prof-mastery-bar-fill');
    const progWrap = U.byId('prof-mastery-progressbar');
    if (barEl) barEl.style.width = overallPct + '%';
    if (progWrap) progWrap.setAttribute('aria-valuenow', String(Math.round(overallPct)));

    // Subject-level Mastery Progress Bars
    ['Physics', 'Chemistry', 'Biology'].forEach(function (subj) {
      const m = Number((ms.subjectMastered && ms.subjectMastered[subj]) || 0);
      const t = Number((ms.subjectTotals && ms.subjectTotals[subj]) || 0);
      const pct = t > 0 ? Math.min(100, Math.round((m / t) * 1000) / 10) : 0;
      const key = subj.toLowerCase();

      const textEl = U.byId('prof-bar-' + key + '-text');
      const fillEl = U.byId('prof-bar-' + key + '-fill');
      if (textEl) textEl.textContent = U.formatNumber(m) + ' / ' + U.formatNumber(t) + ' (' + pct + '%)';
      if (fillEl) fillEl.style.width = pct + '%';
    });

    // Profile KPI & 3-Stage Revision Totals
    const totalChapters = SYL ? SYL.getTotalChapterCount() : 83;
    const revTotals = ms.revisionTotals || { wrong: 0, weak: 0, last: 0 };

    U.byId('prof-stat-tests').textContent = String(prof.totalTestsTaken || 0);
    U.byId('prof-stat-accuracy').textContent = Number(prof.overallAccuracy || 0) + '%';
    U.byId('prof-stat-chapters-done').textContent = String(ms.chaptersFullyMastered || 0) + ' / ' + totalChapters;
    U.byId('prof-stat-rev-wrong').textContent = String(revTotals.wrong || 0);
    U.byId('prof-stat-rev-weak').textContent = String(revTotals.weak || 0);
    U.byId('prof-stat-rev-last').textContent = String(revTotals.last || 0);

    // Render currently selected Profile tab
    switchProfileTab(state.activeTab);
  }

  // --------------------------------------------------------------------------
  // 6. TAB 1: COLLAPSIBLE NEET 2027 83-CHAPTER DIRECTORY TREE
  //    Includes 3-Stage Revision Sections + Fixed Chapter Sets + Preserved History
  // --------------------------------------------------------------------------
  function groupSubmissionsByChapter(submissions) {
    const map = {};
    (submissions || []).forEach(function (s) {
      const cid = String(s.chapterId || '');
      if (!cid) return;
      if (!map[cid]) map[cid] = [];
      map[cid].push(s);
    });
    return map;
  }

  function renderChapterDirectoryTree() {
    const container = U.byId('prof-chapter-tree');
    const data = getDisplayedData();
    if (!container || !data || !SYL) return;

    U.clearNode(container);

    const searchQ = String((U.byId('prof-chapter-search') && U.byId('prof-chapter-search').value) || '').trim();
    const subjectFilter = String((U.byId('prof-subject-filter') && U.byId('prof-subject-filter').value) || 'all');
    const onlyLoaded = Boolean(U.byId('prof-chapter-only-loaded') && U.byId('prof-chapter-only-loaded').checked);

    const readOnlyFriend = isViewingFriend();
    const chapterMastery = data.chapterMastery || {};
    const fixedSetProgress = data.fixedSetProgress || {};
    const subsByChapter = groupSubmissionsByChapter(data.submissions || []);

    const subjectsToRender = subjectFilter === 'all' ? SYL.getSubjects() : [subjectFilter];
    const frag = document.createDocumentFragment();
    let totalRenderedChapters = 0;

    subjectsToRender.forEach(function (subject) {
      let chapters = SYL.searchChapters(searchQ, subject);
      if (onlyLoaded) {
        chapters = chapters.filter(function (ch) {
          const bankMeta = state.catalog.chaptersById[ch.id];
          const subs = subsByChapter[ch.id] || [];
          return (bankMeta && Number(bankMeta.totalQuestions || 0) > 0) || subs.length > 0;
        });
      }

      if (chapters.length === 0) return;

      totalRenderedChapters += chapters.length;
      const isSubjExpanded = Boolean(searchQ) || Boolean(state.expandedSubjects[subject]);

      // Compute subject summary counts
      let subjBank = 0;
      let subjMastered = 0;
      chapters.forEach(function (ch) {
        const bm = state.catalog.chaptersById[ch.id];
        const cm = chapterMastery[ch.id];
        subjBank += bm ? Number(bm.totalQuestions || 0) : 0;
        subjMastered += cm ? Number(cm.masteredCount || 0) : 0;
      });
      const subjPct = subjBank > 0 ? Math.min(100, Math.round((subjMastered / subjBank) * 1000) / 10) : 0;

      const groupEl = U.el('div', { className: 'tree-subject-group' });

      const subjToggle = U.el('button', {
        type: 'button',
        className: 'tree-subject-toggle',
        'aria-expanded': isSubjExpanded ? 'true' : 'false',
        onClick: function () {
          state.expandedSubjects[subject] = !state.expandedSubjects[subject];
          renderChapterDirectoryTree();
        }
      }, [
        U.el('div', { className: 'tree-subject-left' }, [
          U.el('span', { className: 'tree-chevron', text: isSubjExpanded ? 'v' : '>' }),
          U.el('span', { text: subject + ' (' + chapters.length + ' Chapters)' })
        ]),
        U.el('div', { className: 'tree-subject-meta' }, [
          U.el('span', { text: U.formatNumber(subjMastered) + ' / ' + U.formatNumber(subjBank) + ' Mastered (' + subjPct + '%)' })
        ])
      ]);
      groupEl.appendChild(subjToggle);

      if (isSubjExpanded) {
        const bodyEl = U.el('div', { className: 'tree-subject-body' });

        chapters.forEach(function (ch) {
          bodyEl.appendChild(buildChapterTreeNode(
            ch,
            state.catalog.chaptersById[ch.id] || null,
            chapterMastery[ch.id] || null,
            state.catalog.fixedSetsByChapter[ch.id] || [],
            fixedSetProgress,
            subsByChapter[ch.id] || [],
            readOnlyFriend
          ));
        });

        groupEl.appendChild(bodyEl);
      }

      frag.appendChild(groupEl);
    });

    if (totalRenderedChapters === 0) {
      container.appendChild(U.el('div', { className: 'empty-state' }, [
        U.el('h3', { className: 'empty-state-title', text: 'No Matching Chapters' }),
        U.el('p', {
          className: 'empty-state-desc',
          text: onlyLoaded
            ? 'No chapters with questions match your filter yet. Uncheck "Only chapters with questions" to see all 83 official NEET 2027 chapters.'
            : 'No NEET 2027 chapter matches your search query.'
        })
      ]));
      return;
    }

    container.appendChild(frag);
  }

  function buildChapterTreeNode(ch, bankMeta, masteryRec, fixedSets, fixedSetProgress, chapterSubs, readOnlyFriend) {
    const isExpanded = Boolean(state.expandedChapters[ch.id]);
    const totalQ = bankMeta ? Number(bankMeta.totalQuestions || 0) : 0;
    const masteredQ = masteryRec ? Math.min(totalQ > 0 ? totalQ : Infinity, Number(masteryRec.masteredCount || 0)) : 0;
    const wrongQ = masteryRec ? Number(masteryRec.wrongCount || 0) : 0;
    const weakQ = masteryRec ? Number(masteryRec.weakCount || 0) : 0;
    const lastQ = masteryRec ? Number(masteryRec.lastCount || 0) : 0;
    const pct = totalQ > 0 ? Math.min(100, Math.round((masteredQ / totalQ) * 100)) : 0;

    const node = U.el('div', { className: 'tree-chapter-node' });

    const badges = [
      U.el('span', {
        className: 'badge ' + (totalQ > 0 && masteredQ >= totalQ ? 'badge-correct' : 'badge-section'),
        text: masteredQ + '/' + totalQ + ' (' + pct + '%)'
      })
    ];

    if (wrongQ > 0) {
      badges.push(U.el('span', { className: 'badge badge-wrong', text: wrongQ + ' Wrong' }));
    }
    if (weakQ > 0) {
      badges.push(U.el('span', { className: 'badge badge-upcoming', text: weakQ + ' Weak' }));
    }
    if (lastQ > 0) {
      badges.push(U.el('span', { className: 'badge badge-draft', text: lastQ + ' Last' }));
    }
    if (chapterSubs.length > 0) {
      badges.push(U.el('span', { className: 'badge badge-topic', text: chapterSubs.length + ' Attempt(s)' }));
    }

    const toggleBtn = U.el('button', {
      type: 'button',
      className: 'tree-chapter-toggle',
      'aria-expanded': isExpanded ? 'true' : 'false',
      onClick: function () {
        state.expandedChapters[ch.id] = !state.expandedChapters[ch.id];
        renderChapterDirectoryTree();
      }
    }, [
      U.el('div', { className: 'tree-chapter-main' }, [
        U.el('span', { className: 'tree-chevron', text: isExpanded ? 'v' : '>' }),
        U.el('div', null, [
          U.el('span', { className: 'tree-chapter-title', text: ch.name }),
          U.el('span', {
            className: 'tree-chapter-sub',
            text: ch.id + ' • Class ' + ch.classLevel + ' • ' + ch.branch + ' • Bank: ' + totalQ + ' Qs'
          })
        ])
      ]),
      U.el('div', { className: 'tree-chapter-badges' }, badges)
    ]);

    node.appendChild(toggleBtn);

    if (!isExpanded) {
      return node;
    }

    // Expanded Chapter Body
    const body = U.el('div', { className: 'tree-chapter-body' });

    // Mini chapter mastery bar
    const barFill = U.el('div', { className: 'progress-fill progress-fill-green' });
    barFill.style.width = pct + '%';
    body.appendChild(U.el('div', { className: 'progress-track' }, [barFill]));

    // ---- SUBSECTION A: 3-STAGE REVISION SECTIONS (COUNT DISPLAYED IN FRONT OF SECTION NAME) ----
    const revSection = U.el('div', { className: 'tree-subsection' });
    revSection.appendChild(U.el('h4', { className: 'tree-subsection-title', text: '3-Stage Targeted Revision (All Wrong Questions Across Chapter)' }));

    const revGrid = U.el('div', { className: 'revision-buckets-grid' }, [
      buildRevisionBucketCard(
        ch,
        'wrong',
        'Wrong ( Revision 1 )',
        wrongQ,
        'Correct moves to Weak ( Revision 2 ). Wrong stays here (+1 wrong count).',
        'rev-bucket-wrong',
        readOnlyFriend
      ),
      buildRevisionBucketCard(
        ch,
        'weak',
        'Weak ( Revision 2 )',
        weakQ,
        'Correct moves to Last Before Correct. Wrong moves back to Wrong ( Revision 1 ).',
        'rev-bucket-weak',
        readOnlyFriend
      ),
      buildRevisionBucketCard(
        ch,
        'last',
        'Last Before Correct ( Revision 3 )',
        lastQ,
        'Correct graduates permanently to Correct (Mastered). Wrong stays here (never demotes to Weak).',
        'rev-bucket-last',
        readOnlyFriend
      )
    ]);
    revSection.appendChild(revGrid);
    body.appendChild(revSection);

    // ---- SUBSECTION B: PERMANENT PREDEFINED FIXED CHAPTER TESTS ----
    const fixedSection = U.el('div', { className: 'tree-subsection' });
    fixedSection.appendChild(U.el('h4', {
      className: 'tree-subsection-title',
      text: 'Permanent Fixed Chapter Tests (' + fixedSets.length + ')'
    }));

    if (fixedSets.length === 0) {
      fixedSection.appendChild(U.el('div', {
        className: 'card-subtext',
        text: totalQ > 0
          ? 'No predefined Fixed Tests configured yet for this chapter. Administrator can split the ' + totalQ + ' Bank questions in Admin Tab 2.'
          : 'No questions added to this chapter\'s permanent Question Bank yet.'
      }));
    } else {
      const fixedGrid = U.el('div', { className: 'fixed-sets-grid' });
      fixedSets.forEach(function (fs) {
        const prog = fixedSetProgress[fs.setId] || null;
        const card = U.el('div', { className: 'fixed-set-card' }, [
          U.el('div', { className: 'fixed-set-title', text: fs.title }),
          U.el('div', {
            className: 'fixed-set-meta',
            text: fs.questionCount + ' Qs • ' + fs.durationMinutes + ' min • ' + U.formatMarkingScheme(fs.positiveMarks, fs.negativeMarks)
          }),
          U.el('div', {
            className: prog ? 'fixed-set-progress' : 'fixed-set-meta',
            text: prog
              ? ('Best: ' + prog.bestMarks + '/' + prog.maxMarks + ' (' + prog.bestCorrect + '/' + prog.totalQuestions + ' right • ' + prog.attempts + ' attempt' + (prog.attempts > 1 ? 's' : '') + ')')
              : 'Not attempted yet'
          })
        ]);

        if (!readOnlyFriend) {
          card.appendChild(U.el('button', {
            type: 'button',
            className: prog ? 'btn btn-secondary btn-xs btn-block' : 'btn btn-primary btn-xs btn-block',
            text: prog ? 'Re-Attempt Fixed Test' : 'Start Fixed Test',
            onClick: function () { launchFixedChapterTest(fs); }
          }));
        }

        fixedGrid.appendChild(card);
      });
      fixedSection.appendChild(fixedGrid);
    }
    body.appendChild(fixedSection);

    // ---- SUBSECTION C: PRESERVED CHAPTER ATTEMPT HISTORY & PDF SCORECARDS ----
    const histSection = U.el('div', { className: 'tree-subsection' });
    histSection.appendChild(U.el('h4', {
      className: 'tree-subsection-title',
      text: 'Preserved Test Results & Scorecards (' + chapterSubs.length + ')'
    }));

    if (chapterSubs.length === 0) {
      histSection.appendChild(U.el('div', {
        className: 'card-subtext',
        text: 'No attempts recorded under this chapter yet.'
      }));
    } else {
      const list = U.el('div', { className: 'chapter-attempts-list' });
      chapterSubs.forEach(function (sub) {
        list.appendChild(U.el('div', { className: 'chapter-attempt-row' }, [
          U.el('div', { className: 'chapter-attempt-info' }, [
            U.el('span', { className: 'badge badge-topic', text: U.formatSourceTypeLabel(sub.sourceType) }),
            U.el('strong', { text: sub.testTitle || 'Practice Test' }),
            U.el('span', { className: 'text-muted', text: sub.submittedAtIST || '--' })
          ]),
          U.el('div', { className: 'chapter-attempt-stats' }, [
            U.el('span', { text: 'Att: ' + sub.attempted + '/' + sub.totalQuestions }),
            U.el('span', { className: 'text-green', text: 'Right: ' + sub.correct }),
            U.el('span', { className: 'text-red', text: 'Wrong: ' + sub.wrong }),
            U.el('strong', { text: sub.marksObtained + '/' + sub.maxMarks + ' (' + sub.accuracyPercent + '%)' }),
            U.el('button', {
              type: 'button',
              className: 'btn btn-outline btn-xs',
              text: 'Scorecard / PDF',
              onClick: function () { openPreservedScorecard(sub.submissionId); }
            })
          ])
        ]));
      });
      histSection.appendChild(list);
    }
    body.appendChild(histSection);

    node.appendChild(body);
    return node;
  }

  /**
   * Renders one Revision Bucket Card with the question count placed directly
   * in front of the exact section name as requested.
   */
  function buildRevisionBucketCard(ch, stageKey, sectionName, count, descText, styleClass, readOnlyFriend) {
    const card = U.el('div', { className: 'rev-bucket-card ' + styleClass }, [
      U.el('div', { className: 'rev-bucket-head' }, [
        U.el('span', { className: 'rev-bucket-count', text: String(count) }),
        U.el('span', { className: 'rev-bucket-name grow', text: sectionName })
      ]),
      U.el('p', { className: 'rev-bucket-desc', text: descText })
    ]);

    if (!readOnlyFriend) {
      card.appendChild(U.el('button', {
        type: 'button',
        className: count > 0 ? 'btn btn-primary btn-xs btn-block' : 'btn btn-outline btn-xs btn-block',
        disabled: count <= 0,
        text: count > 0 ? ('Open Revision (' + count + ' Qs)') : '0 Questions Pending',
        onClick: function () {
          launchRevisionSection(ch.id, stageKey, sectionName);
        }
      }));
    }

    return card;
  }

  function launchFixedChapterTest(fixedSet) {
    if (!fixedSet) return;
    if (global.PortalHome && typeof global.PortalHome.openRegistrationForFixedSet === 'function') {
      global.PortalHome.openRegistrationForFixedSet(fixedSet);
    } else {
      U.toast('Test launcher is not ready yet.', 'warning');
    }
  }

  async function launchRevisionSection(chapterId, stage, sectionLabel) {
    if (!state.ownProfileId) {
      U.toast('Please open your Profile first.', 'warning');
      return;
    }

    U.showLoader('Loading ' + sectionLabel + '...');
    try {
      const res = await API.startRevisionSession(state.ownProfileId, chapterId, stage);
      U.hideLoader();

      if (!res.revisionSession) {
        throw new Error('Server did not return revision questions.');
      }

      if (global.PortalCBT && typeof global.PortalCBT.startFromRevisionSession === 'function') {
        global.PortalCBT.startFromRevisionSession(res.revisionSession);
      } else {
        throw new Error('CBT revision engine is not loaded yet.');
      }
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not open revision section.', 'error', 4500);
    }
  }

  // --------------------------------------------------------------------------
  // 7. TAB 2: FRIENDS SEARCH, ADD/REMOVE, LEADERBOARD & FRIEND PROFILE VIEWER
  // --------------------------------------------------------------------------
  function renderFriendsLeaderboard() {
    const tbody = U.byId('prof-leaderboard-body');
    const data = getDisplayedData();
    if (!tbody || !data) return;

    U.clearNode(tbody);

    const readOnlyFriend = isViewingFriend();
    const board = Array.isArray(data.leaderboard) ? data.leaderboard : [];
    const totalBank = (data.masterySummary && data.masterySummary.totalBankQuestions) || state.catalog.totalBankQuestions || 0;

    if (board.length === 0) {
      tbody.appendChild(U.el('tr', null, [
        U.el('td', { colspan: '8', className: 'text-muted', text: 'No leaderboard entries yet.' })
      ]));
      return;
    }

    const frag = document.createDocumentFragment();
    board.forEach(function (entry) {
      const isCurrentUser = entry.profileId === state.ownProfileId;
      const rankClass = entry.rank === 1
        ? 'lb-rank-1'
        : (entry.rank === 2 ? 'lb-rank-2' : (entry.rank === 3 ? 'lb-rank-3' : ''));

      const fill = U.el('div', { className: 'progress-fill progress-fill-green' });
      fill.style.width = Math.min(100, Number(entry.masteryPercent || 0)) + '%';

      const nameCellContent = isCurrentUser
        ? [U.el('strong', { text: entry.profileName + ' (You)' })]
        : [
            U.el('button', {
              type: 'button',
              className: 'lb-name-btn',
              text: entry.profileName,
              title: 'Inspect ' + entry.profileName + '\'s full profile & results',
              onClick: function () { openFriendProfile(entry.profileId); }
            })
          ];

      const actionBtns = [];
      if (!isCurrentUser) {
        actionBtns.push(U.el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-xs',
          text: 'View Profile',
          onClick: function () { openFriendProfile(entry.profileId); }
        }));

        if (!readOnlyFriend) {
          actionBtns.push(U.el('button', {
            type: 'button',
            className: 'btn btn-outline btn-xs',
            text: 'Remove',
            onClick: function () { handleRemoveFriend(entry); }
          }));
        }
      } else {
        actionBtns.push(U.el('span', { className: 'text-muted', text: 'Your Profile' }));
      }

      const tr = U.el('tr', { className: isCurrentUser ? 'lb-row-self' : '' }, [
        U.el('td', null, [
          U.el('span', { className: 'lb-rank-pill ' + rankClass, text: '#' + entry.rank })
        ]),
        U.el('td', null, nameCellContent),
        U.el('td', null, [
          U.el('strong', { text: U.formatNumber(entry.totalMasteredCount) }),
          document.createTextNode(' / ' + U.formatNumber(totalBank))
        ]),
        U.el('td', null, [
          U.el('div', { className: 'lb-mini-bar-wrap' }, [
            U.el('div', { className: 'progress-track grow' }, [fill]),
            U.el('span', { text: Number(entry.masteryPercent || 0) + '%' })
          ])
        ]),
        U.el('td', { text: Number(entry.overallAccuracy || 0) + '%' }),
        U.el('td', { text: String(entry.totalTestsTaken || 0) }),
        U.el('td', { text: String(entry.chaptersCompleted || 0) }),
        U.el('td', null, [U.el('div', { className: 'btn-row' }, actionBtns)])
      ]);

      frag.appendChild(tr);
    });

    tbody.appendChild(frag);
  }

  async function openFriendProfile(friendProfileId) {
    if (!friendProfileId) return;
    if (friendProfileId === state.ownProfileId) {
      returnToOwnProfile();
      return;
    }

    U.showLoader('Loading friend\'s profile & mastery data...');
    try {
      await ensureCatalogLoaded(false);
      const res = await API.profileGet({ profileId: friendProfileId });
      U.hideLoader();

      state.viewingFriendId = res.profile.profileId;
      state.viewingFriendData = res;
      state.activeTab = 'chapters';

      showProfileWorkspace();
      renderFullProfileUI();
      U.toast('Viewing ' + res.profile.profileName + '\'s full profile (read-only).', 'info', 3000);
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not load friend profile.', 'error', 4200);
    }
  }

  function returnToOwnProfile() {
    state.viewingFriendId = '';
    state.viewingFriendData = null;
    state.activeTab = 'friends';
    renderFullProfileUI();
  }

  function hideFriendSuggestions() {
    const box = U.byId('friend-search-suggestions');
    if (box) {
      U.clearNode(box);
      box.classList.add('hidden');
    }
  }

  function scheduleFriendNameSearch(queryText) {
    if (state.friendSearchTimerId !== null) {
      window.clearTimeout(state.friendSearchTimerId);
      state.friendSearchTimerId = null;
    }
    state.selectedFriendCandidate = null;

    const trimmed = String(queryText || '').trim();
    if (trimmed.length < 1) {
      hideFriendSuggestions();
      return;
    }

    state.friendSearchTimerId = window.setTimeout(async function () {
      const seq = ++state.friendSearchSeq;
      try {
        const res = await API.profileSearchNames(trimmed, state.ownProfileId);
        if (seq !== state.friendSearchSeq) return;
        renderFriendSuggestions(res.profiles || []);
      } catch (e) {
        // Silent autocomplete failure; user can still submit exact name
      }
    }, 320);
  }

  function renderFriendSuggestions(profiles) {
    const box = U.byId('friend-search-suggestions');
    if (!box) return;
    U.clearNode(box);

    if (!profiles || profiles.length === 0) {
      box.appendChild(U.el('div', {
        className: 'combobox-empty',
        text: 'No matching profile found yet.'
      }));
      box.classList.remove('hidden');
      return;
    }

    const frag = document.createDocumentFragment();
    profiles.forEach(function (p) {
      frag.appendChild(U.el('button', {
        type: 'button',
        className: 'combobox-item',
        role: 'option',
        onMousedown: function (ev) {
          ev.preventDefault();
          state.selectedFriendCandidate = p;
          U.byId('input-friend-name').value = p.profileName;
          hideFriendSuggestions();
        }
      }, [
        U.el('span', { className: 'combobox-item-main', text: p.profileName }),
        U.el('span', {
          className: 'combobox-item-sub',
          text: U.formatNumber(p.totalMasteredCount) + ' Mastered • ' + p.totalTestsTaken + ' Tests • ' + p.overallAccuracy + '% Acc.'
        })
      ]));
    });

    box.appendChild(frag);
    box.classList.remove('hidden');
  }

  async function handleAddFriendSubmit(ev) {
    ev.preventDefault();
    if (isViewingFriend() || !state.ownProfileId) return;

    const errBox = U.byId('friend-add-error');
    errBox.textContent = '';
    errBox.classList.add('hidden');
    hideFriendSuggestions();

    const input = U.byId('input-friend-name');
    const rawName = String((input && input.value) || '').replace(/\s+/g, ' ').trim();
    if (rawName.length < 2) {
      errBox.textContent = 'Enter your friend\'s profile name (at least 2 characters).';
      errBox.classList.remove('hidden');
      return;
    }

    const candidateId = (
      state.selectedFriendCandidate &&
      state.selectedFriendCandidate.profileName.toLowerCase() === rawName.toLowerCase()
    ) ? state.selectedFriendCandidate.profileId : '';

    U.showLoader('Adding friend to your leaderboard...');
    try {
      const res = await API.profileAddFriend(state.ownProfileId, rawName, candidateId);
      U.hideLoader();
      state.ownData = res;
      state.selectedFriendCandidate = null;
      if (input) input.value = '';
      renderFullProfileUI();
      U.toast('Added ' + (res.addedFriendName || rawName) + ' to your leaderboard.', 'success', 3200);
    } catch (err) {
      U.hideLoader();
      errBox.textContent = (err && err.message) || 'Could not add friend.';
      errBox.classList.remove('hidden');
    }
  }

  async function handleRemoveFriend(entry) {
    const ok = await U.openConfirmModal({
      title: 'Remove Friend from Leaderboard?',
      message: 'Remove ' + entry.profileName + ' from your comparison leaderboard? You can add them back anytime.',
      confirmLabel: 'Remove',
      confirmClass: 'btn-danger'
    });
    if (!ok) return;

    U.showLoader('Updating friends list...');
    try {
      const res = await API.profileRemoveFriend(state.ownProfileId, entry.profileId);
      U.hideLoader();
      state.ownData = res;
      renderFullProfileUI();
      U.toast('Removed ' + entry.profileName + ' from your leaderboard.', 'info', 2600);
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not remove friend.', 'error', 4000);
    }
  }

  // --------------------------------------------------------------------------
  // 8. TAB 3: COMPLETE PRESERVED RESULTS TABLE & IMMUTABLE PDF SCORECARDS
  // --------------------------------------------------------------------------
  function populateHistoryChapterFilter() {
    const sel = U.byId('prof-history-chapter-filter');
    const data = getDisplayedData();
    if (!sel || !data) return;

    const prev = sel.value;
    U.clearNode(sel);
    sel.appendChild(U.el('option', { value: '', text: 'All Chapters' }));

    const seen = {};
    (data.submissions || []).forEach(function (sub) {
      if (sub.chapterId && !seen[sub.chapterId]) {
        seen[sub.chapterId] = sub.chapterName || sub.chapterId;
      }
    });

    Object.keys(seen)
      .sort(function (a, b) { return seen[a].localeCompare(seen[b]); })
      .forEach(function (cid) {
        sel.appendChild(U.el('option', { value: cid, text: seen[cid] }));
      });

    if (prev && seen[prev]) sel.value = prev;
  }

  function renderAllHistoryTable() {
    const tbody = U.byId('prof-history-table-body');
    const emptyBox = U.byId('prof-history-empty');
    const data = getDisplayedData();
    if (!tbody || !emptyBox || !data) return;

    U.clearNode(tbody);

    const chapFilter = String((U.byId('prof-history-chapter-filter') && U.byId('prof-history-chapter-filter').value) || '');
    const typeFilter = String((U.byId('prof-history-type-filter') && U.byId('prof-history-type-filter').value) || '');

    const filtered = (data.submissions || []).filter(function (sub) {
      if (chapFilter && sub.chapterId !== chapFilter) return false;
      if (typeFilter && sub.sourceType !== typeFilter) return false;
      return true;
    });

    if (filtered.length === 0) {
      emptyBox.classList.remove('hidden');
      return;
    }

    emptyBox.classList.add('hidden');
    const frag = document.createDocumentFragment();

    filtered.forEach(function (sub) {
      frag.appendChild(U.el('tr', null, [
        U.el('td', { text: sub.submittedAtIST || '--' }),
        U.el('td', { text: sub.chapterName || '--' }),
        U.el('td', null, [U.el('strong', { text: sub.testTitle || '--' })]),
        U.el('td', null, [U.el('span', { className: 'badge badge-topic', text: U.formatSourceTypeLabel(sub.sourceType) })]),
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
            onClick: function () { openPreservedScorecard(sub.submissionId); }
          })
        ])
      ]));
    });

    tbody.appendChild(frag);
  }

  async function openPreservedScorecard(submissionId) {
    if (!submissionId) return;

    U.showLoader('Loading preserved Green/Red scorecard...');
    try {
      const res = await API.getSubmissionScorecard(submissionId);
      U.hideLoader();

      if (!res.scorecard) {
        U.toast('Scorecard data unavailable.', 'error');
        return;
      }

      const backLabel = isViewingFriend()
        ? ('Back to ' + state.viewingFriendData.profile.profileName + '\'s Profile')
        : 'Back to Profile';

      U.renderScorecardView(res.scorecard, {
        backLabel: backLabel,
        onBack: function () {
          U.switchView('view-profile');
        }
      });
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not load scorecard.', 'error', 4500);
    }
  }

  // --------------------------------------------------------------------------
  // 9. EVENT BINDINGS
  // --------------------------------------------------------------------------
  function init() {
    if (state.initialized) return;
    state.initialized = true;

    // Header navigation
    const btnBackHome = U.byId('btn-profile-home');
    if (btnBackHome) {
      btnBackHome.addEventListener('click', function () {
        if (global.PortalHome) global.PortalHome.openHome({ refresh: false });
      });
    }

    const btnSwitch = U.byId('btn-profile-switch');
    if (btnSwitch) btnSwitch.addEventListener('click', handleSwitchProfileClick);

    const btnBackToMine = U.byId('btn-back-to-my-profile');
    if (btnBackToMine) btnBackToMine.addEventListener('click', returnToOwnProfile);

    // Profile Entry Form
    const entryExamSel = U.byId('select-profile-exam');
    const entryOtherGrp = U.byId('group-profile-exam-other');
    if (entryExamSel && entryOtherGrp) {
      entryExamSel.addEventListener('change', function () {
        entryOtherGrp.classList.toggle('hidden', entryExamSel.value !== 'OTHER');
      });
    }

    const entryForm = U.byId('form-profile-enter');
    if (entryForm) entryForm.addEventListener('submit', handleProfileEnterSubmit);

    // Edit Metadata & Refresh
    const btnEditMeta = U.byId('btn-prof-edit-meta');
    const btnCancelMeta = U.byId('btn-prof-cancel-meta');
    const editMetaForm = U.byId('form-prof-edit-meta');
    const btnRefresh = U.byId('btn-prof-refresh');

    if (btnEditMeta) btnEditMeta.addEventListener('click', openEditMetaForm);
    if (btnCancelMeta) btnCancelMeta.addEventListener('click', closeEditMetaForm);
    if (editMetaForm) editMetaForm.addEventListener('submit', handleSaveMetaSubmit);
    if (btnRefresh) btnRefresh.addEventListener('click', function () { refreshDisplayedProfile(true); });

    // Sub-Navigation Tabs
    const navTabs = U.byId('profile-nav-tabs');
    if (navTabs) {
      navTabs.addEventListener('click', function (ev) {
        const btn = ev.target.closest('[data-prof-tab]');
        if (!btn) return;
        switchProfileTab(btn.dataset.profTab);
      });
    }

    // Chapter Directory Tree Controls
    const chapSearch = U.byId('prof-chapter-search');
    const subjFilter = U.byId('prof-subject-filter');
    const onlyLoadedChk = U.byId('prof-chapter-only-loaded');
    const btnExpandAll = U.byId('btn-tree-expand-all');
    const btnCollapseAll = U.byId('btn-tree-collapse-all');

    if (chapSearch) chapSearch.addEventListener('input', renderChapterDirectoryTree);
    if (subjFilter) subjFilter.addEventListener('change', renderChapterDirectoryTree);
    if (onlyLoadedChk) onlyLoadedChk.addEventListener('change', renderChapterDirectoryTree);

    if (btnExpandAll) {
      btnExpandAll.addEventListener('click', function () {
        if (!SYL) return;
        SYL.getSubjects().forEach(function (s) { state.expandedSubjects[s] = true; });
        SYL.getAllChapters().forEach(function (ch) { state.expandedChapters[ch.id] = true; });
        renderChapterDirectoryTree();
      });
    }

    if (btnCollapseAll) {
      btnCollapseAll.addEventListener('click', function () {
        state.expandedChapters = {};
        renderChapterDirectoryTree();
      });
    }

    // Friends Search & Add Form
    const friendInput = U.byId('input-friend-name');
    const friendForm = U.byId('form-add-friend');
    if (friendInput) {
      friendInput.addEventListener('input', function () {
        scheduleFriendNameSearch(friendInput.value);
      });
      friendInput.addEventListener('blur', function () {
        window.setTimeout(hideFriendSuggestions, 160);
      });
    }
    if (friendForm) friendForm.addEventListener('submit', handleAddFriendSubmit);

    // History Filters
    const histChapFilter = U.byId('prof-history-chapter-filter');
    const histTypeFilter = U.byId('prof-history-type-filter');
    if (histChapFilter) histChapFilter.addEventListener('change', renderAllHistoryTable);
    if (histTypeFilter) histTypeFilter.addEventListener('change', renderAllHistoryTable);
  }

  // --------------------------------------------------------------------------
  // 10. EXPORT PUBLIC NAMESPACE
  // --------------------------------------------------------------------------
  global.PortalProfile = Object.freeze({
    init: init,
    open: open,
    updateCatalogCache: updateCatalogCache,
    setActiveProfileSummary: setActiveProfileSummary,
    getActiveProfile: getActiveProfile,
    refreshIfActive: function () {
      if (state.ownProfileId) return refreshDisplayedProfile(false);
      return Promise.resolve();
    }
  });
})(window);