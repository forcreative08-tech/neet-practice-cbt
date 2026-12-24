/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — CORE UTILITIES & RENDERING ENGINE (Part 5/8)
 * ============================================================================
 * - 100% RAM-only (zero localStorage, zero sessionStorage, zero cookies)
 * - Zero innerHTML (100% safe DOM construction via createElement + textContent)
 * - Authoritative server-synced IST clock (Asia/Kolkata, UTC+05:30)
 * - Zero-CDN Science Symbol / Superscript / Subscript / Fraction / Sqrt Parser
 * - Safe SVG/Image Diagram Validator + Local Canvas Compressor
 * - Reusable Searchable NEET 2027 Chapter Combobox Widget
 * - Unified 2-Stage Printable PDF Scorecard Renderer (Tests & 3-Stage Revision)
 * ============================================================================
 */

'use strict';

(function (global) {
  // --------------------------------------------------------------------------
  // 1. IN-RAM CLOCK OFFSET & IST FORMATTERS
  // --------------------------------------------------------------------------
  let clockOffsetMs = 0;
  let hasServerClockSync = false;

  const IST_CLOCK_FMT = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  const IST_DATETIME_FMT = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const IST_PARTS_FMT = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  function syncServerClock(serverNowMs) {
    const num = Number(serverNowMs);
    if (Number.isFinite(num) && num > 1700000000000) {
      clockOffsetMs = num - Date.now();
      hasServerClockSync = true;
    }
  }

  function nowMs() {
    return Date.now() + clockOffsetMs;
  }

  function isClockSynced() {
    return hasServerClockSync;
  }

  function formatISTClock(ms) {
    const target = Number.isFinite(ms) ? ms : nowMs();
    return IST_CLOCK_FMT.format(new Date(target)) + ' IST';
  }

  function formatISTDateTime(ms) {
    const num = Number(ms);
    if (!Number.isFinite(num) || num <= 0) return '--';
    return IST_DATETIME_FMT.format(new Date(num)) + ' IST';
  }

  function istInputToIso(datetimeLocalStr) {
    const s = String(datetimeLocalStr || '').trim();
    if (!s) return '';
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/.exec(s);
    if (!m) return '';
    return m[1] + 'T' + m[2] + ':' + (m[3] || '00') + '+05:30';
  }

  function msToIstInput(ms) {
    const num = Number(ms);
    if (!Number.isFinite(num) || num <= 0) return '';
    const parts = IST_PARTS_FMT.formatToParts(new Date(num));
    const map = {};
    parts.forEach(function (p) { map[p.type] = p.value; });
    const hour = map.hour === '24' ? '00' : map.hour;
    return map.year + '-' + map.month + '-' + map.day + 'T' + hour + ':' + map.minute;
  }

  function formatCountdown(msRemaining) {
    const totalSec = Math.max(0, Math.floor(Number(msRemaining || 0) / 1000));
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = function (n) { return (n < 10 ? '0' : '') + n; };
    if (days > 0) {
      return days + 'd ' + pad(hrs) + 'h ' + pad(mins) + 'm ' + pad(secs) + 's';
    }
    return pad(hrs) + ':' + pad(mins) + ':' + pad(secs);
  }

  function formatDurationSeconds(totalSeconds) {
    const sec = Math.max(0, Math.floor(Number(totalSeconds || 0)));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    const parts = [];
    if (hrs > 0) parts.push(hrs + 'h');
    if (mins > 0 || hrs > 0) parts.push(mins + 'm');
    parts.push(rem + 's');
    return parts.join(' ');
  }

  function formatMarkingScheme(pos, neg) {
    const p = Number(pos || 4);
    const n = Number(neg || 0);
    return '+' + p + ' / ' + (n > 0 ? ('-' + n) : '0');
  }

  function formatSignedMarks(val) {
    const n = Number(val || 0);
    if (n > 0) return '+' + n;
    return String(n);
  }

  function formatNumber(n) {
    const num = Number(n || 0);
    return Number.isFinite(num) ? num.toLocaleString('en-IN') : '0';
  }

  function formatSourceTypeLabel(sourceType) {
    if (sourceType === 'fixed') return 'Fixed Test';
    if (sourceType === 'revision') return 'Revision';
    return 'Random Test';
  }


  // --------------------------------------------------------------------------
  // 2. SAFE DOM BUILDERS & VIEW / LOADER / TOAST / MODAL HELPERS
  // --------------------------------------------------------------------------
  function byId(id) {
    return document.getElementById(id);
  }

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  /**
   * Safe DOM factory. Never uses innerHTML.
   */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs && typeof attrs === 'object') {
      Object.keys(attrs).forEach(function (key) {
        const val = attrs[key];
        if (val === undefined || val === null || val === false) return;
        if (key === 'className') {
          node.className = String(val);
        } else if (key === 'text') {
          node.textContent = String(val);
        } else if (key === 'dataset' && typeof val === 'object') {
          Object.keys(val).forEach(function (dk) {
            node.dataset[dk] = String(val[dk]);
          });
        } else if (key.startsWith('on') && typeof val === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), val);
        } else if (key === 'disabled' || key === 'checked' || key === 'selected' || key === 'required' || key === 'readOnly') {
          node[key] = Boolean(val);
        } else if (key === 'value') {
          node.value = String(val);
        } else {
          node.setAttribute(key, String(val));
        }
      });
    }

    if (children !== undefined && children !== null) {
      const list = Array.isArray(children) ? children : [children];
      list.forEach(function (child) {
        if (child === undefined || child === null || child === false) return;
        if (typeof child === 'string' || typeof child === 'number') {
          node.appendChild(document.createTextNode(String(child)));
        } else if (child instanceof Node) {
          node.appendChild(child);
        }
      });
    }

    return node;
  }

  const ALL_VIEWS = [
    'view-home',
    'view-profile',
    'view-register',
    'view-exam',
    'view-scorecard',
    'view-admin'
  ];

  function switchView(targetViewId) {
    ALL_VIEWS.forEach(function (id) {
      const node = byId(id);
      if (!node) return;
      if (id === targetViewId) {
        node.classList.remove('hidden');
      } else {
        node.classList.add('hidden');
      }
    });
    window.scrollTo(0, 0);
  }

  function showLoader(message) {
    const overlay = byId('global-loader');
    const text = byId('global-loader-text');
    if (text) text.textContent = message || 'Loading...';
    if (overlay) overlay.classList.remove('hidden');
  }

  function hideLoader() {
    const overlay = byId('global-loader');
    if (overlay) overlay.classList.add('hidden');
  }

  function toast(message, type, durationMs) {
    const container = byId('toast-container');
    if (!container) return;

    const kind = ['success', 'error', 'warning', 'info'].indexOf(type) !== -1 ? type : 'info';
    const item = el('div', {
      className: 'toast toast-' + kind,
      role: 'status',
      text: String(message || '')
    });

    container.appendChild(item);

    const ttl = Number(durationMs) > 0 ? Number(durationMs) : 4000;
    window.setTimeout(function () {
      if (item.parentNode === container) {
        container.removeChild(item);
      }
    }, ttl);
  }

  let activeConfirmResolver = null;
  let confirmModalBound = false;

  function openConfirmModal(opts) {
    const options = opts || {};
    const modal = byId('modal-confirm');
    const titleNode = byId('modal-confirm-title');
    const msgNode = byId('modal-confirm-msg');
    const btnCancel = byId('btn-modal-confirm-cancel');
    const btnOk = byId('btn-modal-confirm-ok');

    if (!modal || !btnCancel || !btnOk) {
      return Promise.resolve(false);
    }

    if (!confirmModalBound) {
      confirmModalBound = true;
      btnCancel.addEventListener('click', function () {
        modal.classList.add('hidden');
        if (activeConfirmResolver) {
          const resolve = activeConfirmResolver;
          activeConfirmResolver = null;
          resolve(false);
        }
      });
      btnOk.addEventListener('click', function () {
        modal.classList.add('hidden');
        if (activeConfirmResolver) {
          const resolve = activeConfirmResolver;
          activeConfirmResolver = null;
          resolve(true);
        }
      });
    }

    if (titleNode) titleNode.textContent = options.title || 'Confirm Action';
    if (msgNode) msgNode.textContent = options.message || 'Are you sure you want to proceed?';
    btnOk.textContent = options.confirmLabel || 'Confirm';
    btnOk.className = 'btn ' + (options.confirmClass || 'btn-danger');
    modal.classList.remove('hidden');

    return new Promise(function (resolve) {
      activeConfirmResolver = resolve;
    });
  }


  // --------------------------------------------------------------------------
  // 3. REUSABLE SEARCHABLE NEET 2027 CHAPTER COMBOBOX WIDGET
  //    Strictly permits ONLY official NMC NEET 2027 chapters from NEET_SYLLABUS
  // --------------------------------------------------------------------------
  function createChapterCombobox(options) {
    const opts = options || {};
    const wrapEl = byId(opts.wrapId);
    const inputEl = byId(opts.inputId);
    const hiddenEl = byId(opts.hiddenId);
    const listEl = byId(opts.listId);
    const getChapterMeta = typeof opts.getChapterMeta === 'function' ? opts.getChapterMeta : null;
    const onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;

    if (!wrapEl || !inputEl || !hiddenEl || !listEl || !global.NEET_SYLLABUS) {
      return {
        getValue: function () { return ''; },
        setValue: function () {},
        refresh: function () {},
        clear: function () {}
      };
    }

    let selectedId = '';
    let filteredChapters = [];
    let activeIdx = -1;
    let isOpen = false;

    function formatDisplay(ch) {
      if (!ch) return '';
      const meta = getChapterMeta ? getChapterMeta(ch.id) : null;
      const qSuffix = (meta && Number(meta.totalQuestions) > 0)
        ? (' [' + meta.totalQuestions + ' Qs]')
        : '';
      return ch.subject + ' - ' + ch.name + qSuffix;
    }

    function openList(queryText) {
      filteredChapters = global.NEET_SYLLABUS.searchChapters(queryText, '');
      activeIdx = filteredChapters.length > 0 ? 0 : -1;
      renderList();
      listEl.classList.remove('hidden');
      isOpen = true;
    }

    function closeList() {
      listEl.classList.add('hidden');
      isOpen = false;
      activeIdx = -1;
    }

    function renderList() {
      clearNode(listEl);
      if (filteredChapters.length === 0) {
        listEl.appendChild(el('div', {
          className: 'combobox-empty',
          text: 'No official NEET 2027 chapter matches your search.'
        }));
        return;
      }

      const frag = document.createDocumentFragment();
      filteredChapters.forEach(function (ch, idx) {
        const meta = getChapterMeta ? getChapterMeta(ch.id) : null;
        const qCount = meta ? Number(meta.totalQuestions || 0) : 0;
        const fCount = meta ? Number(meta.fixedSetsCount || 0) : 0;

        const subParts = [ch.id, ch.subject, 'Class ' + ch.classLevel, ch.branch];
        if (meta) {
          subParts.push('Bank: ' + qCount + ' Qs');
          if (fCount > 0) subParts.push(fCount + ' Fixed Set(s)');
        }

        const itemBtn = el('button', {
          type: 'button',
          className: 'combobox-item' + (idx === activeIdx ? ' active' : ''),
          role: 'option',
          'aria-selected': ch.id === selectedId ? 'true' : 'false',
          onMousedown: function (ev) {
            ev.preventDefault(); // Prevent blur before selection registers
            commitSelection(ch.id, true);
          }
        }, [
          el('span', { className: 'combobox-item-main', text: ch.name }),
          el('span', { className: 'combobox-item-sub', text: subParts.join(' • ') })
        ]);

        frag.appendChild(itemBtn);
      });
      listEl.appendChild(frag);
    }

    function commitSelection(chapterId, notify) {
      const ch = global.NEET_SYLLABUS.getChapterById(chapterId);
      if (!ch) {
        selectedId = '';
        hiddenEl.value = '';
        inputEl.value = '';
        closeList();
        if (notify && onSelect) onSelect(null);
        return;
      }

      selectedId = ch.id;
      hiddenEl.value = ch.id;
      inputEl.value = formatDisplay(ch);
      closeList();
      if (notify && onSelect) onSelect(ch);
    }

    function highlightItem(nextIdx) {
      if (filteredChapters.length === 0) return;
      activeIdx = Math.max(0, Math.min(filteredChapters.length - 1, nextIdx));
      const nodes = listEl.querySelectorAll('.combobox-item');
      nodes.forEach(function (n, idx) {
        n.classList.toggle('active', idx === activeIdx);
      });
      if (nodes[activeIdx] && typeof nodes[activeIdx].scrollIntoView === 'function') {
        nodes[activeIdx].scrollIntoView({ block: 'nearest' });
      }
    }

    inputEl.addEventListener('focus', function () {
      const curCh = selectedId ? global.NEET_SYLLABUS.getChapterById(selectedId) : null;
      const isShowingFormatted = curCh && inputEl.value === formatDisplay(curCh);
      openList(isShowingFormatted ? '' : inputEl.value);
    });

    inputEl.addEventListener('input', function () {
      openList(inputEl.value);
    });

    inputEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (!isOpen) openList('');
        else highlightItem(activeIdx + 1);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (isOpen) highlightItem(activeIdx - 1);
      } else if (ev.key === 'Enter') {
        if (isOpen && activeIdx >= 0 && filteredChapters[activeIdx]) {
          ev.preventDefault();
          commitSelection(filteredChapters[activeIdx].id, true);
        }
      } else if (ev.key === 'Escape') {
        closeList();
      }
    });

    inputEl.addEventListener('blur', function () {
      window.setTimeout(function () {
        if (!isOpen) return;
        closeList();
        // Enforce strict NEET 2027 chapter selection on blur
        const typed = String(inputEl.value || '').trim();
        if (!typed) {
          commitSelection('', true);
          return;
        }
        const resolved = global.NEET_SYLLABUS.resolveChapterByNameOrId(typed);
        if (resolved) {
          commitSelection(resolved.id, true);
        } else if (selectedId) {
          const prev = global.NEET_SYLLABUS.getChapterById(selectedId);
          inputEl.value = prev ? formatDisplay(prev) : '';
        } else {
          inputEl.value = '';
          hiddenEl.value = '';
        }
      }, 140);
    });

    document.addEventListener('click', function (ev) {
      if (isOpen && !wrapEl.contains(ev.target)) {
        closeList();
      }
    });

    return {
      getValue: function () {
        return selectedId;
      },
      setValue: function (chapterId, triggerChange) {
        commitSelection(chapterId, Boolean(triggerChange));
      },
      refresh: function () {
        if (selectedId) {
          const ch = global.NEET_SYLLABUS.getChapterById(selectedId);
          if (ch && document.activeElement !== inputEl) {
            inputEl.value = formatDisplay(ch);
          }
        }
        if (isOpen) renderList();
      },
      clear: function () {
        commitSelection('', false);
      }
    };
  }


  // --------------------------------------------------------------------------
  // 4. SCHEDULE EVALUATION HELPER (MATCHES BACKEND Code.gs EXACTLY)
  // --------------------------------------------------------------------------
  function computeTestScheduleState(test, currentMs) {
    const now = Number.isFinite(currentMs) ? currentMs : nowMs();
    const mode = test.scheduleMode || 'anytime';
    const startMs = Number(test.startTimeMs || 0);
    const endMs = Number(test.endTimeMs || 0);
    const durationMin = Number(test.durationMinutes || 60);

    if (test.status === 'draft') {
      return {
        category: 'draft',
        badgeText: 'Draft',
        badgeClass: 'badge-draft',
        scheduleText: 'Hidden from students',
        countdownMs: 0,
        canStart: false,
        buttonLabel: 'Draft'
      };
    }

    if (test.status === 'closed') {
      return {
        category: 'closed',
        badgeText: 'Closed',
        badgeClass: 'badge-closed',
        scheduleText: 'Closed by administrator',
        countdownMs: 0,
        canStart: false,
        buttonLabel: 'Test Closed'
      };
    }

    if (Number(test.totalQuestions || 0) <= 0) {
      return {
        category: 'upcoming',
        badgeText: 'Preparing',
        badgeClass: 'badge-upcoming',
        scheduleText: 'Questions pending in bank',
        countdownMs: 0,
        canStart: false,
        buttonLabel: 'Questions Pending'
      };
    }

    if (mode === 'anytime') {
      return {
        category: 'live',
        badgeText: 'Anytime Practice',
        badgeClass: 'badge-anytime',
        scheduleText: 'Start anytime • ' + durationMin + ' min timer starts on launch',
        countdownMs: 0,
        canStart: true,
        buttonLabel: 'Start Practice Test'
      };
    }

    if (startMs > 0 && now < startMs) {
      return {
        category: 'upcoming',
        badgeText: mode === 'strict' ? 'Scheduled (Strict IST)' : 'Scheduled Window',
        badgeClass: 'badge-upcoming',
        scheduleText: 'Starts: ' + formatISTDateTime(startMs) +
          (mode === 'window' && endMs > 0 ? (' • Closes: ' + formatISTDateTime(endMs)) : ''),
        countdownMs: startMs - now,
        canStart: false,
        buttonLabel: 'Locked Until Start'
      };
    }

    if (mode === 'window') {
      if (endMs > 0 && now > endMs) {
        return {
          category: 'closed',
          badgeText: 'Window Closed',
          badgeClass: 'badge-closed',
          scheduleText: 'Ended: ' + formatISTDateTime(endMs),
          countdownMs: 0,
          canStart: false,
          buttonLabel: 'Window Closed'
        };
      }
      return {
        category: 'live',
        badgeText: 'Live Window',
        badgeClass: 'badge-live',
        scheduleText: 'Open until ' + formatISTDateTime(endMs) + ' • Full ' + durationMin + ' min on start',
        countdownMs: 0,
        canStart: true,
        buttonLabel: 'Take Test Now'
      };
    }

    const strictEndMs = startMs + durationMin * 60000;
    if (now >= strictEndMs) {
      return {
        category: 'closed',
        badgeText: 'Completed',
        badgeClass: 'badge-closed',
        scheduleText: 'Exam slot ended at ' + formatISTDateTime(strictEndMs),
        countdownMs: 0,
        canStart: false,
        buttonLabel: 'Exam Ended'
      };
    }

    return {
      category: 'live',
      badgeText: 'Live Exam Hall',
      badgeClass: 'badge-live',
      scheduleText: 'Started ' + formatISTDateTime(startMs) + ' • Ends strictly at ' + formatISTDateTime(strictEndMs),
      countdownMs: 0,
      canStart: true,
      buttonLabel: 'Join Live Exam'
    };
  }


  // --------------------------------------------------------------------------
  // 5. ZERO-CDN SAFE SCIENCE SYMBOL & FORMULA PARSER (DOM-ONLY, ZERO innerHTML)
  // --------------------------------------------------------------------------
  function findMatchingDelimiter(str, openIndex, openChar, closeChar) {
    let depth = 0;
    for (let i = openIndex; i < str.length; i++) {
      const ch = str[i];
      if (ch === openChar) depth += 1;
      else if (ch === closeChar) {
        depth -= 1;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function findTopLevelComma(str) {
    let parenDepth = 0;
    let braceDepth = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '(') parenDepth += 1;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === '{') braceDepth += 1;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === ',' && parenDepth === 0 && braceDepth === 0) return i;
    }
    return -1;
  }

  function parseScienceNodes(text, depth) {
    const frag = document.createDocumentFragment();
    const str = String(text === null || text === undefined ? '' : text);
    if (!str) return frag;
    if (depth > 8) {
      frag.appendChild(document.createTextNode(str));
      return frag;
    }

    let i = 0;
    let buffer = '';
    const flushBuffer = function () {
      if (buffer.length > 0) {
        frag.appendChild(document.createTextNode(buffer));
        buffer = '';
      }
    };

    while (i < str.length) {
      if (str.startsWith('frac(', i) && (i === 0 || !/[A-Za-z]/.test(str[i - 1]))) {
        const endIdx = findMatchingDelimiter(str, i + 4, '(', ')');
        if (endIdx !== -1) {
          const inner = str.slice(i + 5, endIdx);
          const commaIdx = findTopLevelComma(inner);
          if (commaIdx !== -1) {
            flushBuffer();
            const fracWrap = document.createElement('span');
            fracWrap.className = 'sci-frac';

            const numEl = document.createElement('span');
            numEl.className = 'sci-frac-num';
            numEl.appendChild(parseScienceNodes(inner.slice(0, commaIdx).trim(), depth + 1));

            const denEl = document.createElement('span');
            denEl.className = 'sci-frac-den';
            denEl.appendChild(parseScienceNodes(inner.slice(commaIdx + 1).trim(), depth + 1));

            fracWrap.appendChild(numEl);
            fracWrap.appendChild(denEl);
            frag.appendChild(fracWrap);
            i = endIdx + 1;
            continue;
          }
        }
      }

      if (str.startsWith('sqrt(', i) && (i === 0 || !/[A-Za-z]/.test(str[i - 1]))) {
        const endIdx = findMatchingDelimiter(str, i + 4, '(', ')');
        if (endIdx !== -1) {
          flushBuffer();
          const sqrtWrap = document.createElement('span');
          sqrtWrap.className = 'sci-sqrt';

          const sign = document.createElement('span');
          sign.className = 'sci-sqrt-sign';
          sign.textContent = '\u221A';

          const body = document.createElement('span');
          body.className = 'sci-sqrt-body';
          body.appendChild(parseScienceNodes(str.slice(i + 5, endIdx).trim(), depth + 1));

          sqrtWrap.appendChild(sign);
          sqrtWrap.appendChild(body);
          frag.appendChild(sqrtWrap);
          i = endIdx + 1;
          continue;
        }
      }

      if (str[i] === '^' && str[i + 1] === '{') {
        const endIdx = findMatchingDelimiter(str, i + 1, '{', '}');
        if (endIdx !== -1) {
          flushBuffer();
          const supEl = document.createElement('sup');
          supEl.className = 'sci-sup';
          supEl.appendChild(parseScienceNodes(str.slice(i + 2, endIdx), depth + 1));
          frag.appendChild(supEl);
          i = endIdx + 1;
          continue;
        }
      }

      if (str[i] === '_' && str[i + 1] === '{') {
        const endIdx = findMatchingDelimiter(str, i + 1, '{', '}');
        if (endIdx !== -1) {
          flushBuffer();
          const subEl = document.createElement('sub');
          subEl.className = 'sci-sub';
          subEl.appendChild(parseScienceNodes(str.slice(i + 2, endIdx), depth + 1));
          frag.appendChild(subEl);
          i = endIdx + 1;
          continue;
        }
      }

      buffer += str[i];
      i += 1;
    }

    flushBuffer();
    return frag;
  }

  function renderScienceText(container, text) {
    if (!container) return;
    clearNode(container);
    container.appendChild(parseScienceNodes(text, 0));
  }


  // --------------------------------------------------------------------------
  // 6. SEALED DIAGRAM VALIDATOR, SVG ENCODER & LOCAL CANVAS COMPRESSOR
  // --------------------------------------------------------------------------
  const FORBIDDEN_SVG_RE = /<script|javascript:|vbscript:|on[a-z]+\s*=|<foreignObject|<iframe|<object|<embed|https?:\/\//i;

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function normalizeAndValidateDiagram(rawValue) {
    const raw = String(rawValue || '').trim();
    if (!raw) return { ok: true, value: '' };

    const maxChars = (global.PORTAL_CONFIG && global.PORTAL_CONFIG.DIAGRAM_MAX_CHARS) || 42000;

    if (raw.startsWith('<svg') && raw.endsWith('</svg>')) {
      if (FORBIDDEN_SVG_RE.test(raw)) {
        return { ok: false, error: 'SVG diagram contains forbidden active script or external URL.' };
      }
      const dataUri = 'data:image/svg+xml;base64,' + utf8ToBase64(raw);
      if (dataUri.length > maxChars) {
        return { ok: false, error: 'Encoded SVG diagram exceeds ' + maxChars + ' character limit.' };
      }
      return { ok: true, value: dataUri };
    }

    if (/^assets\/diagrams\/[a-zA-Z0-9._/-]+$/.test(raw) && raw.indexOf('..') === -1) {
      return { ok: true, value: raw };
    }

    const match = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/=]+)$/.exec(raw);
    if (!match) {
      return {
        ok: false,
        error: 'External URLs are blocked. Use inline <svg>, base64 image data URI, or assets/diagrams/ path.'
      };
    }

    if (raw.length > maxChars) {
      return { ok: false, error: 'Diagram exceeds ' + maxChars + ' character Google Sheets cell limit.' };
    }

    if (match[1] === 'svg+xml') {
      try {
        if (FORBIDDEN_SVG_RE.test(base64ToUtf8(match[2]))) {
          return { ok: false, error: 'Base64 SVG contains forbidden script or external URL.' };
        }
      } catch (e) {
        return { ok: false, error: 'Malformed base64 SVG payload.' };
      }
    }

    return { ok: true, value: raw };
  }

  function compressImageFileToDataUri(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('No file selected.'));
        return;
      }

      const maxChars = (global.PORTAL_CONFIG && global.PORTAL_CONFIG.DIAGRAM_MAX_CHARS) || 42000;
      const maxWidth = (global.PORTAL_CONFIG && global.PORTAL_CONFIG.DIAGRAM_MAX_WIDTH_PX) || 760;

      if (file.type === 'image/svg+xml') {
        const textReader = new FileReader();
        textReader.onload = function () {
          const check = normalizeAndValidateDiagram(String(textReader.result || ''));
          if (!check.ok) reject(new Error(check.error));
          else resolve(check.value);
        };
        textReader.onerror = function () { reject(new Error('Failed to read SVG file.')); };
        textReader.readAsText(file);
        return;
      }

      if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(file.type)) {
        reject(new Error('Please select a PNG, JPG, WebP, GIF, or SVG image.'));
        return;
      }

      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Failed to read image file.')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('Invalid or corrupted image file.')); };
        img.onload = function () {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas compression unavailable in this browser.'));
            return;
          }

          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }

          const attempts = [
            { scale: 1.0, mime: 'image/webp', quality: 0.78 },
            { scale: 1.0, mime: 'image/webp', quality: 0.60 },
            { scale: 0.8, mime: 'image/webp', quality: 0.52 },
            { scale: 0.65, mime: 'image/webp', quality: 0.45 },
            { scale: 0.85, mime: 'image/jpeg', quality: 0.65 },
            { scale: 0.65, mime: 'image/jpeg', quality: 0.50 },
            { scale: 0.50, mime: 'image/jpeg', quality: 0.42 }
          ];

          for (let i = 0; i < attempts.length; i++) {
            const a = attempts[i];
            const w = Math.max(120, Math.round(width * a.scale));
            const h = Math.max(80, Math.round(height * a.scale));
            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);

            const dataUri = canvas.toDataURL(a.mime, a.quality);
            if (dataUri.length <= maxChars) {
              resolve(dataUri);
              return;
            }
          }

          reject(new Error('Diagram is still too large after compression. Crop tightly around the diagram and try again.'));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }


  // --------------------------------------------------------------------------
  // 7. UNIFIED 2-STAGE PRINTABLE PDF SCORECARD RENDERER (TESTS & REVISION)
  // --------------------------------------------------------------------------
  let scorecardFilterBound = false;
  let scorecardPrintBound = false;
  let scorecardBackHandler = null;
  let scorecardProfileHandler = null;

  function renderScorecardView(scorecard, options) {
    const opts = options || {};
    const summary = scorecard.summary || {};
    const student = scorecard.student || {};

    scorecardBackHandler = typeof opts.onBack === 'function' ? opts.onBack : function () {
      switchView('view-home');
    };

    const btnBack = byId('btn-scorecard-back');
    if (btnBack) {
      btnBack.textContent = opts.backLabel || 'Back';
      btnBack.onclick = function () {
        if (scorecardBackHandler) scorecardBackHandler();
      };
    }

    const btnOpenProfile = byId('btn-scorecard-open-profile');
    if (btnOpenProfile) {
      if (typeof opts.onOpenProfile === 'function') {
        scorecardProfileHandler = opts.onOpenProfile;
        btnOpenProfile.classList.remove('hidden');
        btnOpenProfile.onclick = function () {
          if (scorecardProfileHandler) scorecardProfileHandler();
        };
      } else {
        scorecardProfileHandler = null;
        btnOpenProfile.classList.add('hidden');
        btnOpenProfile.onclick = null;
      }
    }

    if (!scorecardPrintBound) {
      scorecardPrintBound = true;
      const btnPrint = byId('btn-print-scorecard');
      if (btnPrint) {
        btnPrint.addEventListener('click', function () {
          window.print();
        });
      }
    }

    if (!scorecardFilterBound) {
      scorecardFilterBound = true;
      const filterWrap = byId('sc-sheet-filters');
      if (filterWrap) {
        filterWrap.addEventListener('click', function (ev) {
          const tab = ev.target.closest('[data-sc-filter]');
          if (!tab) return;
          const filter = tab.dataset.scFilter || 'all';
          filterWrap.querySelectorAll('.filter-tab').forEach(function (b) {
            b.classList.toggle('active', b === tab);
          });
          applyScorecardSheetFilter(filter);
        });
      }
    }

    const filterWrap = byId('sc-sheet-filters');
    if (filterWrap) {
      filterWrap.querySelectorAll('.filter-tab').forEach(function (b) {
        b.classList.toggle('active', b.dataset.scFilter === 'all');
      });
    }

    // ---- PAGE 1: Header, Chapter Meta, Mastery Delta & Revision Summary ----
    const portalName = (global.PORTAL_CONFIG && global.PORTAL_CONFIG.PORTAL_NAME) || 'NEET CBT Practice Portal';
    byId('sc-portal-name').textContent = portalName.toUpperCase() + ' — OFFICIAL SCORECARD';
    byId('sc-test-title').textContent = scorecard.testTitle || 'Practice Test';

    const chapMetaEl = byId('sc-chapter-meta');
    if (chapMetaEl) {
      const parts = [];
      if (scorecard.subject) parts.push(scorecard.subject);
      if (scorecard.chapterName) parts.push(scorecard.chapterName);
      if (scorecard.sourceType) parts.push(formatSourceTypeLabel(scorecard.sourceType));
      chapMetaEl.textContent = parts.join(' • ');
    }

    byId('sc-submission-id').textContent = scorecard.submissionId || '--';
    byId('sc-submitted-ist').textContent = scorecard.submittedAtIST || '--';

    // Newly Mastered Unique Questions Banner
    const masteryBanner = byId('sc-newly-mastered-banner');
    if (masteryBanner) {
      const newlyMastered = Number(scorecard.newlyMasteredCount || 0);
      if (newlyMastered > 0) {
        masteryBanner.textContent = '+' + newlyMastered + ' unique question(s) graduated permanently into Correct (Mastered) for your NEET Mastery Progress.';
        masteryBanner.classList.remove('hidden');
      } else {
        masteryBanner.textContent = '';
        masteryBanner.classList.add('hidden');
      }
    }

    // 3-Stage Revision Evaluation Transition Summary
    const revBox = byId('sc-revision-summary-box');
    if (revBox) {
      clearNode(revBox);
      const rev = scorecard.revisionEvaluation;
      if (rev) {
        revBox.appendChild(el('strong', {
          text: 'Revision Evaluation Summary — ' + (rev.stageLabel || 'Revision')
        }));

        const chips = el('div', { className: 'sc-rev-grid' }, [
          el('span', { className: 'sc-rev-chip', text: 'Evaluated: ' + rev.attempted + ' / ' + rev.totalInBucketBefore }),
          el('span', { className: 'sc-rev-chip text-green', text: 'Moved Up: ' + rev.promotedCount }),
          el('span', { className: 'sc-rev-chip text-green', text: 'Graduated to Correct: ' + rev.graduatedToCorrectCount }),
          el('span', { className: 'sc-rev-chip text-red', text: 'Demoted to Wrong: ' + rev.demotedCount }),
          el('span', { className: 'sc-rev-chip', text: 'Stayed in Stage: ' + rev.stayedCount }),
          el('span', { className: 'sc-rev-chip text-muted', text: 'Unattempted (Untouched): ' + rev.unattemptedUntouched })
        ]);
        revBox.appendChild(chips);

        if (rev.updatedBuckets) {
          const b = rev.updatedBuckets;
          revBox.appendChild(el('div', {
            className: 'card-subtext',
            text: 'Updated Chapter Counts — Wrong ( Revision 1 ): ' + b.wrong +
              ' | Weak ( Revision 2 ): ' + b.weak +
              ' | Last Before Correct ( Revision 3 ): ' + b.last +
              ' | Correct (Mastered): ' + b.correct
          }));
        }
        revBox.classList.remove('hidden');
      } else {
        revBox.classList.add('hidden');
      }
    }

    byId('sc-student-name').textContent = student.name || '--';
    byId('sc-student-age').textContent = student.age ? (student.age + ' Years') : '--';
    byId('sc-student-exam').textContent = student.exam || '--';
    byId('sc-time-taken').textContent = formatDurationSeconds(summary.timeTakenSeconds);
    byId('sc-marking-scheme').textContent = formatMarkingScheme(scorecard.positiveMarks, scorecard.negativeMarks);

    const marksObtained = Number(summary.marksObtained || 0);
    const maxMarks = Number(summary.maxMarks || 0);
    const pct = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 10000) / 100 : 0;

    byId('sc-marks-display').textContent = marksObtained + ' / ' + maxMarks;
    byId('sc-percentage-display').textContent = pct + '%';
    byId('sc-accuracy-display').textContent = Number(summary.accuracyPercent || 0) + '%';

    byId('sc-stat-attempted').textContent = String(summary.attempted || 0);
    byId('sc-stat-correct').textContent = String(summary.correct || 0);
    byId('sc-stat-wrong').textContent = String(summary.wrong || 0);
    byId('sc-stat-unattempted').textContent = String(summary.unattempted || 0);

    // Section-wise Breakdown Table
    const secBody = byId('sc-section-table-body');
    clearNode(secBody);
    (Array.isArray(scorecard.sectionBreakdown) ? scorecard.sectionBreakdown : []).forEach(function (sec) {
      secBody.appendChild(el('tr', null, [
        el('td', null, [el('strong', { text: sec.sectionName || 'General' })]),
        el('td', { text: String(sec.total || 0) }),
        el('td', { text: String(sec.attempted || 0) }),
        el('td', { className: 'text-green', text: String(sec.correct || 0) }),
        el('td', { className: 'text-red', text: String(sec.wrong || 0) }),
        el('td', { text: String(sec.unattempted || 0) }),
        el('td', null, [el('strong', { text: String(sec.marks || 0) + ' / ' + String(sec.maxMarks || 0) })])
      ]));
    });

    // ---- PAGE 2+: Color-Coded Green / Red Answer Sheet ----
    const reviewDisabledBox = byId('sc-review-disabled-msg');
    const sheetList = byId('sc-answer-sheet-list');
    clearNode(sheetList);

    if (!scorecard.allowReview || !Array.isArray(scorecard.answerSheet) || scorecard.answerSheet.length === 0) {
      reviewDisabledBox.classList.remove('hidden');
      if (filterWrap) filterWrap.classList.add('hidden');
    } else {
      reviewDisabledBox.classList.add('hidden');
      if (filterWrap) filterWrap.classList.remove('hidden');

      const frag = document.createDocumentFragment();
      scorecard.answerSheet.forEach(function (item) {
        const status = item.status === 'correct'
          ? 'correct'
          : (item.status === 'wrong' ? 'wrong' : 'unattempted');

        const card = el('article', {
          className: 'sc-q-card sc-q-' + status,
          dataset: { status: status }
        });

        const statusLabel = status === 'correct' ? 'Correct' : (status === 'wrong' ? 'Wrong' : 'Left');
        const metaChildren = [
          el('span', { text: 'Q' + (item.questionOrder || item.globalIndex) + ' (' + (item.sectionName || 'General') + ')' }),
          el('span', { className: 'badge badge-' + status, text: statusLabel })
        ];

        if (item.topicName) {
          metaChildren.push(el('span', { className: 'badge badge-topic', text: item.topicName }));
        }

        if (Number(item.wrongCount || 0) > 0) {
          metaChildren.push(el('span', {
            className: 'badge badge-wrong-counter',
            text: 'Wrong: ' + Number(item.wrongCount) + 'x'
          }));
        }

        card.appendChild(el('div', { className: 'sc-q-head' }, [
          el('div', { className: 'sc-q-meta' }, metaChildren),
          el('span', { className: 'sc-q-marks', text: formatSignedMarks(item.marksAwarded) + ' Marks' })
        ]));

        const body = el('div', { className: 'sc-q-body' });
        renderScienceText(body, item.questionText || '');
        card.appendChild(body);

        if (item.diagramData) {
          const check = normalizeAndValidateDiagram(item.diagramData);
          if (check.ok && check.value) {
            card.appendChild(el('img', {
              className: 'sc-q-diagram',
              src: check.value,
              alt: 'Diagram for Question ' + (item.questionOrder || item.globalIndex)
            }));
          }
        }

        const optsWrap = el('div', { className: 'sc-q-options' });
        const optsObj = item.options || {};
        ['A', 'B', 'C', 'D'].forEach(function (key) {
          let optClass = 'sc-opt-row';
          if (key === item.correctOption) {
            optClass += ' sc-opt-correct';
          } else if (key === item.selectedOption && status === 'wrong') {
            optClass += ' sc-opt-wrong-picked';
          }

          const optSpan = el('span');
          renderScienceText(optSpan, optsObj[key] || '');
          optsWrap.appendChild(el('div', { className: optClass }, [
            el('strong', { text: '(' + key + ')' }),
            optSpan
          ]));
        });
        card.appendChild(optsWrap);

        const yourAnsText = item.selectedOption ? ('Option ' + item.selectedOption) : 'Not Attempted';
        const verdictChildren = [
          el('span', {
            className: status === 'correct' ? 'text-green' : (status === 'wrong' ? 'text-red' : 'text-muted'),
            text: 'Your Answer: ' + yourAnsText
          }),
          el('span', {
            className: 'text-green',
            text: 'Correct Answer: Option ' + (item.correctOption || '--')
          })
        ];

        if (item.prevStageLabel && item.nextStageLabel) {
          const arrow = (item.prevStageLabel === item.nextStageLabel)
            ? ('Remained in ' + item.nextStageLabel)
            : (item.prevStageLabel + ' -> ' + item.nextStageLabel);
          verdictChildren.push(el('span', { className: 'sc-q-transition', text: 'Stage: ' + arrow }));
        }

        card.appendChild(el('div', { className: 'sc-q-verdict' }, verdictChildren));

        if (item.explanation) {
          const expBox = el('div', { className: 'sc-q-explanation' });
          expBox.appendChild(el('strong', { text: 'Explanation: ' }));
          expBox.appendChild(parseScienceNodes(item.explanation, 0));
          card.appendChild(expBox);
        }

        frag.appendChild(card);
      });

      sheetList.appendChild(frag);
    }

    switchView('view-scorecard');
  }

  function applyScorecardSheetFilter(filter) {
    const cards = document.querySelectorAll('#sc-answer-sheet-list .sc-q-card');
    cards.forEach(function (card) {
      const match = (filter === 'all') || (card.dataset.status === filter);
      card.classList.toggle('sc-filter-hidden', !match);
    });
  }


  // --------------------------------------------------------------------------
  // 8. SAFE CSV EXPORTER (ZERO LIBRARIES, FORMULA-INJECTION SAFE)
  // --------------------------------------------------------------------------
  function escapeCsvCell(val) {
    let str = String(val === null || val === undefined ? '' : val);
    if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
    if (/[",\r\n]/.test(str)) str = '"' + str.replace(/"/g, '""') + '"';
    return str;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.map(escapeCsvCell).join(',')];
    rows.forEach(function (row) {
      lines.push(row.map(escapeCsvCell).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }


  // --------------------------------------------------------------------------
  // 9. EXPORT PUBLIC NAMESPACE
  // --------------------------------------------------------------------------
  global.PortalUtils = Object.freeze({
    syncServerClock: syncServerClock,
    nowMs: nowMs,
    isClockSynced: isClockSynced,
    formatISTClock: formatISTClock,
    formatISTDateTime: formatISTDateTime,
    istInputToIso: istInputToIso,
    msToIstInput: msToIstInput,
    formatCountdown: formatCountdown,
    formatDurationSeconds: formatDurationSeconds,
    formatMarkingScheme: formatMarkingScheme,
    formatSignedMarks: formatSignedMarks,
    formatNumber: formatNumber,
    formatSourceTypeLabel: formatSourceTypeLabel,

    byId: byId,
    clearNode: clearNode,
    el: el,
    switchView: switchView,
    showLoader: showLoader,
    hideLoader: hideLoader,
    toast: toast,
    openConfirmModal: openConfirmModal,
    createChapterCombobox: createChapterCombobox,

    computeTestScheduleState: computeTestScheduleState,
    parseScienceNodes: parseScienceNodes,
    renderScienceText: renderScienceText,
    normalizeAndValidateDiagram: normalizeAndValidateDiagram,
    compressImageFileToDataUri: compressImageFileToDataUri,
    renderScorecardView: renderScorecardView,
    downloadCsv: downloadCsv
  });
})(window);