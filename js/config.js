/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — PORTAL CONFIGURATION (Part 1 of 8)
 * ============================================================================
 * SECURITY NOTE:
 *   - NEVER put your Admin password, personal info, or any private API key here.
 *   - Paste ONLY your public Google Apps Script Web App URL (ending in /exec).
 * ============================================================================
 */

'use strict';

window.PORTAL_CONFIG = Object.freeze({
  // Paste your Google Apps Script Web App URL (starts with https://script.google.com/macros/s/ and ends with /exec)
  API_URL: 'https://script.google.com/macros/s/AKfycbzDZHNFYEZAGz6sVOYW4jIFwvGZzC0KN5pN6-oWlo8UmLG_M5YxrXd9Mwjp1oUehsoB/exec',

  // Portal Branding
  PORTAL_NAME: 'NEET CBT Practice Portal',
  PORTAL_SUBTITLE: 'NEET 2027 Mastery Question Bank & Realistic NTA CBT Practice',

  // Live Server Auto-Save & Accountability Tuning (Quota-Safe for Google Apps Script)
  AUTO_SYNC_DEBOUNCE_MS: 3500,     // Batches rapid answer clicks into 1 server save every 3.5s
  AUTO_SYNC_HEARTBEAT_MS: 45000,   // Retries pending sync if network briefly dipped
  LIVE_TAKERS_POLL_MS: 25000,      // Lightweight live CBT takers badge refresh interval
  REQUEST_TIMEOUT_MS: 25000,       // 25s timeout before clean retry prompt

  // Default NEET Practice Presets
  DEFAULT_POSITIVE_MARKS: 4,
  DEFAULT_NEGATIVE_MARKS: 1,
  DEFAULT_FIXED_SET_SPLITS: Object.freeze([100, 100, 50]),

  // Profile & Leaderboard Limits
  MAX_FRIENDS_PER_PROFILE: 50,

  // Local Canvas Diagram Compressor Limits (Safely under Google Sheets' 50,000-char cell limit)
  DIAGRAM_MAX_WIDTH_PX: 760,
  DIAGRAM_MAX_CHARS: 42000
});