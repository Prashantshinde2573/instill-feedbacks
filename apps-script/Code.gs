/**
 * Instill · Alight Pilot Experience Survey — Google Apps Script backend
 * ---------------------------------------------------------------------
 * Google Sheets is the only data store. This script is deployed as a Web App
 * ("Execute as: Me", "Who has access: Anyone") and exposes a single JSON API:
 *
 *   POST  <web-app-url>   body (text/plain): {"action": "...", "payload": {...}, "token": "..."}
 *
 * Public actions   : public.config, public.submit, public.track, admin.login
 * Admin actions    : everything else — require a valid signed admin token.
 *
 * Secrets live ONLY in Script Properties (never in the sheet or frontend):
 *   ADMIN_EMAIL, ADMIN_PASSWORD_HASH, TOKEN_SECRET, TOKEN_VERSION, SPREADSHEET_ID (standalone scripts)
 * See DEPLOYMENT.md for the full setup.
 */

// ───────────────────────────── Constants ─────────────────────────────

var SCHEMA_VERSION = '1';

var SHEET_NAMES = {
  RESPONSES: 'Survey Responses',
  EVENTS: 'Analytics Events',
  SETTINGS: 'Survey Settings',
  ADMIN: 'Admin Configuration'
};

var RESPONSE_HEADERS = [
  'Response ID', 'Submission Date', 'Submission Time', 'Completion Duration (sec)',
  'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10', 'Q11', 'Q12', 'Q13', 'Q14',
  'Respondent Name', 'Respondent Email', 'Respondent Country'
];
var COL = { NAME: 18, EMAIL: 19, COUNTRY: 20 }; // 0-based positions in RESPONSE_HEADERS
var EVENT_HEADERS = ['Event ID', 'Event Type', 'Timestamp', 'Session ID', 'Device Type', 'Response ID', 'Additional Metadata'];
var SETTINGS_HEADERS = ['Setting Key', 'Setting Value', 'Last Updated'];
var ADMIN_HEADERS = ['Config Key', 'Config Value', 'Last Updated'];

var SETTING_KEYS = {
  title: 'Survey Title',
  description: 'Survey Description',
  status: 'Survey Status',
  publicLink: 'Public Survey Link'
};

var DEFAULT_SETTINGS = {
  title: 'Alight Pilot Experience Survey',
  description: 'Thank you for participating in the Instill pilot. We would like to understand your experience, the value you received, and opportunities to improve. Your candid feedback will help inform potential future use at Alight.',
  status: 'active',
  publicLink: ''
};

/** Countries offered in the respondent's Country dropdown (identical list in the frontend). */
var COUNTRIES = ["Afghanistan", "Albania", "Algeria", "American Samoa", "Andorra", "Angola", "Anguilla", "Antarctica", "Antigua and Barbuda", "Argentina", "Armenia", "Aruba", "Australia", "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bermuda", "Bhutan", "Bolivia", "Bonaire, Sint Eustatius and Saba", "Bosnia and Herzegovina", "Botswana", "Bouvet Island", "Brazil", "British Indian Ocean Territory", "Brunei", "Bulgaria", "Burkina Faso", "Burundi", "Cambodia", "Cameroon", "Canada", "Cape Verde", "Cayman Islands", "Central African Republic", "Chad", "Chile", "China", "Christmas Island", "Cocos (Keeling) Islands", "Colombia", "Comoros", "Congo (DRC)", "Congo (Republic)", "Cook Islands", "Costa Rica", "Croatia", "Cuba", "Curaçao", "Cyprus", "Czechia", "Côte d'Ivoire", "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Falkland Islands (Malvinas)", "Faroe Islands", "Fiji", "Finland", "France", "French Guiana", "French Polynesia", "French Southern Territories", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Gibraltar", "Greece", "Greenland", "Grenada", "Guadeloupe", "Guam", "Guatemala", "Guernsey", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Heard Island and McDonald Islands", "Honduras", "Hong Kong", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Isle of Man", "Israel", "Italy", "Jamaica", "Japan", "Jersey", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg", "Macao", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Martinique", "Mauritania", "Mauritius", "Mayotte", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Montserrat", "Morocco", "Mozambique", "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands", "New Caledonia", "New Zealand", "Nicaragua", "Niger", "Nigeria", "Niue", "Norfolk Island", "North Korea", "North Macedonia", "Northern Mariana Islands", "Norway", "Oman", "Pakistan", "Palau", "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Pitcairn", "Poland", "Portugal", "Puerto Rico", "Qatar", "Romania", "Russia", "Rwanda", "Réunion", "Saint Barthélemy", "Saint Helena, Ascension and Tristan da Cunha", "Saint Kitts and Nevis", "Saint Lucia", "Saint Martin (French part)", "Saint Pierre and Miquelon", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Sint Maarten (Dutch part)", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Georgia and the South Sandwich Islands", "South Korea", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Svalbard and Jan Mayen", "Sweden", "Switzerland", "Syria", "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tokelau", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Turks and Caicos Islands", "Tuvalu", "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "United States Minor Outlying Islands", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Virgin Islands, British", "Virgin Islands, U.S.", "Wallis and Futuna", "Western Sahara", "Yemen", "Zambia", "Zimbabwe", "Åland Islands"];

var EVENT_TYPES = { VIEW: 'FORM_VIEW', START: 'FORM_START', SUBMIT: 'FORM_SUBMIT', ABANDON: 'FORM_ABANDON' };
var PUBLIC_EVENT_TYPES = ['FORM_VIEW', 'FORM_START', 'FORM_ABANDON']; // FORM_SUBMIT is written by the server only
var DEVICE_TYPES = ['desktop', 'tablet', 'mobile', 'unknown'];

var VIEW_DEDUPE_SECONDS = 30 * 60;      // one FORM_VIEW per session per 30 minutes
var SESSION_TTL_SECONDS = 6 * 60 * 60;  // CacheService maximum
var DATA_CACHE_SECONDS = 90;            // short-lived aggregate cache
var TOKEN_TTL_SHORT_MS = 12 * 60 * 60 * 1000;
var TOKEN_TTL_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000;
var MAX_LOGIN_FAILURES = 5;
var LOGIN_LOCK_SECONDS = 15 * 60;
var MAX_TEXT_LENGTH = 5000;

/** The 14 survey questions — wording and options must remain exactly as approved. */
var QUESTIONS = [
  { id: 'q1', type: 'single', required: true, text: 'How frequently did you review Instill insights during the pilot?',
    options: ['After most meetings', 'Several times a week', 'About once a week', 'Occasionally', 'Rarely or never'] },
  { id: 'q2', type: 'single', required: true, text: 'To what extent did Instill provide insights about how you or your team work together that you would not otherwise have had?',
    options: ['Not at all', 'Slightly', 'Moderately', 'Significantly', 'Very significantly', 'Not enough experience to assess'] },
  { id: 'q3', type: 'multi', required: true, text: 'In which areas, if any, did Instill provide meaningful value? (Select all that apply.)',
    options: ['Awareness of my own contributions', 'Understanding team dynamics', 'Meeting effectiveness', 'Awareness of team strengths',
      'Identifying opportunities for improvement', 'Reinforcing positive team behaviors',
      'Understanding how our culture shows up in everyday interactions', 'Other', 'None yet'] },
  { id: 'q4', type: 'single', required: true, text: 'Did you change any of your own behaviors or actions as a result of insights provided by Instill?',
    options: ['Yes, multiple times', 'Yes, at least once', 'Not yet, but I intend to', 'No', 'Not enough experience to assess'] },
  { id: 'q5', type: 'single', required: true, text: 'To what extent did Instill help your team identify opportunities to work more effectively together?',
    options: ['Not at all', 'Slightly', 'Moderately', 'Significantly', 'Very significantly', 'Not enough experience to assess'] },
  { id: 'q6', type: 'single', required: true, text: 'How valuable is the ability to receive ongoing intelligence about team behaviors and culture directly from everyday work interactions?',
    options: ['Not valuable', 'Slightly valuable', 'Moderately valuable', 'Very valuable', 'Extremely valuable', 'Unsure'] },
  { id: 'q7', type: 'single', required: true, text: 'How comfortable were you with Instill\u2019s presence in your meetings?',
    options: ['Very uncomfortable', 'Somewhat uncomfortable', 'Neutral', 'Somewhat comfortable', 'Very comfortable', 'Not enough experience to assess'] },
  { id: 'q8', type: 'single', required: true, text: 'How comfortable were you with Instill\u2019s approach to personal privacy?',
    options: ['Very uncomfortable', 'Somewhat uncomfortable', 'Neutral', 'Somewhat comfortable', 'Very comfortable', 'Not enough information to assess'] },
  { id: 'q9', type: 'single', required: true, text: 'If Instill were made available to you beyond the pilot, would you choose to continue using it?',
    options: ['Definitely yes', 'Probably yes', 'Unsure', 'Probably not', 'Definitely not'] },
  { id: 'q10', type: 'single', required: true, text: 'How likely would you be to recommend Instill to other teams within Alight?',
    options: ['Extremely likely', 'Very likely', 'Somewhat likely', 'Not very likely', 'Not at all likely', 'Not enough experience to assess'] },
  { id: 'q11', type: 'single', required: true, text: 'How would you feel if you could no longer use Instill?',
    options: ['Very disappointed', 'Somewhat disappointed', 'Not disappointed', 'Not enough experience to assess'] },
  { id: 'q12', type: 'text', required: false, text: 'Can you share a specific example of an insight, action or improvement that resulted from your experience with Instill? (Optional)' },
  { id: 'q13', type: 'text', required: false, text: 'What could Instill do differently to improve your experience with its existing capabilities? (Optional)' },
  { id: 'q14', type: 'text', required: false, text: 'What else could Instill deliver or do differently to make it even more valuable, helpful or intuitive for you and your team? (Optional)' }
];

// ───────────────────────────── HTTP entry points ─────────────────────────────

function doGet() {
  return json_({ ok: true, data: { service: 'instill-alight-survey-api', schemaVersion: SCHEMA_VERSION } });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: { code: 'BAD_REQUEST', message: 'Request body must be JSON.' } });
  }
  return json_(route_(req));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function ApiError(code, message, retryable) {
  this.code = code;
  this.message = message;
  this.retryable = !!retryable;
}
// Inherit from Error so the Apps Script editor shows the real message instead of [object Object].
ApiError.prototype = Object.create(Error.prototype);
ApiError.prototype.constructor = ApiError;
ApiError.prototype.name = 'ApiError';
ApiError.prototype.toString = function () { return this.code + ': ' + this.message; };

var PUBLIC_ROUTES = {
  'public.config': function () { return getPublicConfig_(); },
  'public.submit': function (p) { return submitSurveyResponse(p); },
  'public.track': function (p) { return trackAnalyticsEvent(p); },
  'admin.login': function (p) { return adminLogin_(p); }
};

var ADMIN_ROUTES = {
  'admin.session': function (p, claims) { return { email: claims.sub, expiresAt: claims.exp }; },
  'admin.logout': function (p, claims) { return adminLogout_(claims); },
  'admin.overview': function (p) { return getOverview_(p); },
  'admin.responses': function (p) { return getSurveyResponses(p); },
  'admin.response': function (p) { return getResponseById(p && p.id); },
  'admin.summary': function (p) { return getResponseSummary(p); },
  'admin.performance': function (p) { return getFormPerformance(p); },
  'admin.settings.get': function () { return getSurveySettings(); },
  'admin.settings.update': function (p) { return updateSurveySettings(p); },
  'admin.export': function (p) { return exportSurveyResponses(p); }
};

function route_(req) {
  var action = String((req && req.action) || '');
  var payload = (req && typeof req.payload === 'object' && req.payload) || {};
  try {
    if (Object.prototype.hasOwnProperty.call(PUBLIC_ROUTES, action)) {
      return { ok: true, data: PUBLIC_ROUTES[action](payload) };
    }
    if (Object.prototype.hasOwnProperty.call(ADMIN_ROUTES, action)) {
      var claims = requireAdmin_(req.token);
      return { ok: true, data: ADMIN_ROUTES[action](payload, claims) };
    }
    throw new ApiError('UNKNOWN_ACTION', 'Unknown action.');
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: { code: err.code, message: err.message, retryable: err.retryable } };
    }
    console.error(action + ' failed: ' + (err && err.stack || err));
    return { ok: false, error: { code: 'SERVER_ERROR', message: 'Something went wrong on the server. Please try again.', retryable: true } };
  }
}

// ───────────────────────────── Spreadsheet setup ─────────────────────────────

function getDb_() {
  // Works both ways:
  //  • Script opened from the sheet (Extensions → Apps Script) → uses that sheet.
  //  • Standalone script (script.google.com) → set Script Property SPREADSHEET_ID to the sheet's ID.
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(String(id).trim());
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new ApiError('NOT_CONFIGURED', 'Spreadsheet not found. Add Script Property SPREADSHEET_ID with your Google Sheet ID (the long code in the sheet URL between /d/ and /edit).');
  return ss;
}

function getSheet_(name) {
  var sh = getDb_().getSheetByName(name);
  if (!sh) throw new ApiError('NOT_CONFIGURED', 'Sheet "' + name + '" is missing. Run initializeSpreadsheet() from the Apps Script editor.');
  return sh;
}

/**
 * Creates the four tabs with headers (idempotent — never deletes data).
 * Run once from the Apps Script editor after pasting this code.
 */
function initializeSpreadsheet() {
  var ss = getDb_();
  var specs = [
    [SHEET_NAMES.RESPONSES, RESPONSE_HEADERS],
    [SHEET_NAMES.EVENTS, EVENT_HEADERS],
    [SHEET_NAMES.SETTINGS, SETTINGS_HEADERS],
    [SHEET_NAMES.ADMIN, ADMIN_HEADERS]
  ];
  var created = [];
  specs.forEach(function (spec) {
    var name = spec[0], headers = spec[1];
    var sh = ss.getSheetByName(name);
    if (!sh) { sh = ss.insertSheet(name); created.push(name); }
    if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
    // Plain-text format keeps dates/answers exactly as written (no auto-conversion).
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#0F0E0E').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  });

  // Remove the default empty "Sheet1" if present.
  var def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);

  // Seed settings that do not exist yet (existing values are preserved).
  var settingsSheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  var existing = readKeyValue_(settingsSheet);
  var now = nowIso_();
  var toAdd = [];
  Object.keys(SETTING_KEYS).forEach(function (k) {
    if (!(SETTING_KEYS[k] in existing)) toAdd.push([SETTING_KEYS[k], DEFAULT_SETTINGS[k], now]);
  });
  if (toAdd.length) appendRows_(settingsSheet, toAdd);

  var adminSheet = ss.getSheetByName(SHEET_NAMES.ADMIN);
  var adminExisting = readKeyValue_(adminSheet);
  var adminRows = [];
  var adminDefaults = {
    'Schema Version': SCHEMA_VERSION,
    'Initialized At': now,
    'Timezone': Session.getScriptTimeZone(),
    'Admin Display Name': 'Survey Admin',
    'Note': 'Non-sensitive configuration only. Credentials live in Apps Script Script Properties.'
  };
  Object.keys(adminDefaults).forEach(function (k) { if (!(k in adminExisting)) adminRows.push([k, adminDefaults[k], now]); });
  if (adminRows.length) appendRows_(adminSheet, adminRows);

  SpreadsheetApp.flush();
  invalidateDataCache_();
  CacheService.getScriptCache().remove('settings');
  var msg = 'Spreadsheet initialized. Created tabs: ' + (created.join(', ') || 'none (already present)');
  console.log(msg);
  return msg;
}

// ───────────────────────────── Admin auth ─────────────────────────────

/**
 * One-time admin setup. Before running, add these Script Properties:
 *   ADMIN_EMAIL     — the admin login email
 *   ADMIN_PASSWORD  — a temporary plain-text password (min 12 chars)
 * This function hashes the password, stores ADMIN_PASSWORD_HASH, DELETES the
 * plain-text ADMIN_PASSWORD property, generates TOKEN_SECRET if missing and
 * signs out every existing admin session.
 */
function setupAdmin() {
  var props = PropertiesService.getScriptProperties();
  var email = normEmail_(props.getProperty('ADMIN_EMAIL'));
  var password = props.getProperty('ADMIN_PASSWORD');
  if (!email || email.indexOf('@') < 1) throw new Error('Set a valid ADMIN_EMAIL Script Property first.');
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD (at least 12 characters) as a Script Property first.');
  var salt = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var iterations = 2000;
  var updates = {
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD_HASH: ['v1', iterations, salt, hashPassword_(password, salt, iterations)].join('$'),
    TOKEN_VERSION: String(Number(props.getProperty('TOKEN_VERSION') || '0') + 1)
  };
  if (!props.getProperty('TOKEN_SECRET')) updates.TOKEN_SECRET = randomSecret_();
  props.setProperties(updates);
  props.deleteProperty('ADMIN_PASSWORD');
  console.log('Admin configured for ' + email + '. Plain-text password removed from Script Properties.');
  return 'ok';
}

/** Signs out every admin session (e.g. if a device is lost). */
function revokeAllAdminSessions() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('TOKEN_VERSION', String(Number(props.getProperty('TOKEN_VERSION') || '0') + 1));
  props.deleteProperty('REVOKED_TOKENS');
  return 'All admin sessions revoked.';
}

function hashPassword_(password, salt, iterations) {
  var h = Utilities.computeHmacSha256Signature(String(password), String(salt));
  var key = Utilities.newBlob(String(salt)).getBytes();
  for (var i = 1; i < iterations; i++) h = Utilities.computeHmacSha256Signature(h, key);
  return b64u_(h);
}

function randomSecret_() {
  var s = '';
  for (var i = 0; i < 4; i++) s += Utilities.getUuid();
  return b64u_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s + Date.now()));
}

function adminLogin_(p) {
  var props = PropertiesService.getScriptProperties();
  var adminEmail = props.getProperty('ADMIN_EMAIL');
  var stored = props.getProperty('ADMIN_PASSWORD_HASH');
  var secret = props.getProperty('TOKEN_SECRET');
  if (!adminEmail || !stored || !secret) throw new ApiError('NOT_CONFIGURED', 'Admin account is not configured yet. Run setupAdmin() in Apps Script.');

  var email = normEmail_(p.email);
  var password = String(p.password || '');
  if (!email || !password) throw new ApiError('INVALID_CREDENTIALS', 'Enter your email and password.');
  if (password.length > 256) throw new ApiError('INVALID_CREDENTIALS', 'Incorrect email or password.');

  var cache = CacheService.getScriptCache();
  var failKey = 'loginfail:' + digestHex_(email).slice(0, 32);
  var fails = Number(cache.get(failKey) || '0');
  if (fails >= MAX_LOGIN_FAILURES) {
    throw new ApiError('TOO_MANY_ATTEMPTS', 'Too many failed attempts. Try again in 15 minutes.');
  }

  var parts = stored.split('$'); // v1$iterations$salt$hash
  var candidate = hashPassword_(password, parts[2], Number(parts[1]));
  var ok = safeEqual_(candidate, parts[3]) && safeEqual_(email, normEmail_(adminEmail));
  if (!ok) {
    cache.put(failKey, String(fails + 1), LOGIN_LOCK_SECONDS);
    Utilities.sleep(400);
    throw new ApiError('INVALID_CREDENTIALS', 'Incorrect email or password.');
  }
  cache.remove(failKey);

  var now = Date.now();
  var claims = {
    sub: normEmail_(adminEmail),
    iat: now,
    exp: now + (p.remember ? TOKEN_TTL_REMEMBER_MS : TOKEN_TTL_SHORT_MS),
    jti: Utilities.getUuid(),
    v: props.getProperty('TOKEN_VERSION') || '0'
  };
  return { token: signToken_(claims, secret), expiresAt: claims.exp, email: claims.sub };
}

function adminLogout_(claims) {
  var props = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var revoked = JSON.parse(props.getProperty('REVOKED_TOKENS') || '{}');
    var now = Date.now();
    Object.keys(revoked).forEach(function (j) { if (revoked[j] < now) delete revoked[j]; });
    revoked[claims.jti] = claims.exp;
    props.setProperty('REVOKED_TOKENS', JSON.stringify(revoked));
  } finally {
    lock.releaseLock();
  }
  return { loggedOut: true };
}

function signToken_(claims, secret) {
  var body = b64u_(Utilities.newBlob(JSON.stringify(claims)).getBytes());
  return body + '.' + b64u_(Utilities.computeHmacSha256Signature(body, secret));
}

function requireAdmin_(token) {
  var unauthorized = new ApiError('UNAUTHORIZED', 'Your session has expired. Please sign in again.');
  if (!token || typeof token !== 'string' || token.length > 2000) throw unauthorized;
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('TOKEN_SECRET');
  if (!secret) throw unauthorized;
  var parts = token.split('.');
  if (parts.length !== 2) throw unauthorized;
  var expected = b64u_(Utilities.computeHmacSha256Signature(parts[0], secret));
  if (!safeEqual_(expected, parts[1])) throw unauthorized;
  var claims;
  try { claims = JSON.parse(Utilities.newBlob(b64uDecode_(parts[0])).getDataAsString()); } catch (e) { throw unauthorized; }
  if (!claims || typeof claims.exp !== 'number' || claims.exp < Date.now()) throw unauthorized;
  if (String(claims.v) !== String(props.getProperty('TOKEN_VERSION') || '0')) throw unauthorized;
  if (normEmail_(claims.sub) !== normEmail_(props.getProperty('ADMIN_EMAIL'))) throw unauthorized;
  var revoked = JSON.parse(props.getProperty('REVOKED_TOKENS') || '{}');
  if (revoked[claims.jti]) throw unauthorized;
  return claims;
}

function b64u_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function b64uDecode_(s) { while (s.length % 4) s += '='; return Utilities.base64DecodeWebSafe(s); }
function digestHex_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)).map(function (b) {
    return ('0' + (b & 0xff).toString(16)).slice(-2);
  }).join('');
}
function safeEqual_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  return diff === 0;
}
function normEmail_(e) { return String(e || '').trim().toLowerCase(); }

// ───────────────────────────── Settings ─────────────────────────────

function readKeyValue_(sheet) {
  var out = {};
  var last = sheet.getLastRow();
  if (last < 2) return out;
  sheet.getRange(2, 1, last - 1, 2).getValues().forEach(function (r) {
    if (r[0] !== '') out[String(r[0])] = cellToString_(r[1]);
  });
  return out;
}

function loadSettings_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('settings');
  if (hit) return JSON.parse(hit);
  var kv = readKeyValue_(getSheet_(SHEET_NAMES.SETTINGS));
  var s = {};
  Object.keys(SETTING_KEYS).forEach(function (k) {
    var v = kv[SETTING_KEYS[k]];
    s[k] = (v === undefined || v === '') ? DEFAULT_SETTINGS[k] : v;
  });
  var out = {
    title: s.title,
    description: s.description,
    status: String(s.status).toLowerCase() === 'inactive' ? 'inactive' : 'active',
    publicLink: s.publicLink || ''
  };
  cache.put('settings', JSON.stringify(out), 60);
  return out;
}

function getPublicConfig_() {
  var s = loadSettings_();
  return { title: s.title, description: s.description, status: s.status };
}

function getSurveySettings() { return loadSettings_(); }

function updateSurveySettings(patch) {
  patch = patch || {};
  var clean = {};
  if ('title' in patch) {
    var t = String(patch.title || '').trim();
    if (!t || t.length > 200) throw new ApiError('VALIDATION', 'Survey title must be 1–200 characters.');
    clean.title = t;
  }
  if ('description' in patch) {
    var d = String(patch.description || '').trim();
    if (d.length > 2000) throw new ApiError('VALIDATION', 'Description must be under 2000 characters.');
    clean.description = d;
  }
  if ('status' in patch) {
    if (['active', 'inactive'].indexOf(patch.status) < 0) throw new ApiError('VALIDATION', 'Status must be active or inactive.');
    clean.status = patch.status;
  }
  if ('publicLink' in patch) {
    var l = String(patch.publicLink || '').trim();
    if (l && !/^https?:\/\/[^\s]+$/i.test(l)) throw new ApiError('VALIDATION', 'Public survey link must be an http(s) URL.');
    clean.publicLink = l;
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new ApiError('BUSY', 'The server is busy. Please try again.', true);
  try {
    var sheet = getSheet_(SHEET_NAMES.SETTINGS);
    var last = sheet.getLastRow();
    var rows = last >= 2 ? sheet.getRange(2, 1, last - 1, 3).getValues() : [];
    var now = nowIso_();
    var appended = [];
    Object.keys(clean).forEach(function (k) {
      var label = SETTING_KEYS[k];
      var found = false;
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === label) { rows[i][1] = safeCell_(clean[k]); rows[i][2] = now; found = true; break; }
      }
      if (!found) appended.push([label, safeCell_(clean[k]), now]);
    });
    if (rows.length) sheet.getRange(2, 1, rows.length, 3).setValues(rows);
    if (appended.length) appendRows_(sheet, appended);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('settings');
  } finally {
    lock.releaseLock();
  }
  return loadSettings_();
}

// ───────────────────────────── Public: submission ─────────────────────────────

/**
 * payload: { sessionId, submissionKey, answers: {q1..q14}, respondent: {name, email, country}, device, clientDurationSec }
 */
function submitSurveyResponse(payload) {
  payload = payload || {};
  var settings = loadSettings_();
  if (settings.status !== 'active') throw new ApiError('SURVEY_INACTIVE', 'This survey is not currently accepting responses.');

  var sessionId = validSessionId_(payload.sessionId);
  var submissionKey = validSessionId_(payload.submissionKey);
  var device = DEVICE_TYPES.indexOf(payload.device) >= 0 ? payload.device : 'unknown';
  var answers = validateAnswers_(payload.answers || {});

  var respondent = validateRespondent_(payload.respondent || {});

  var cache = CacheService.getScriptCache();
  var dupKey = 'subkey:' + submissionKey;
  var prior = cache.get(dupKey);
  if (prior) return { responseId: prior, duplicate: true };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new ApiError('BUSY', 'The server is busy. Please try again.', true);
  try {
    prior = cache.get(dupKey);
    if (prior) return { responseId: prior, duplicate: true };

    // One response per email address.
    var respSheet = getSheet_(SHEET_NAMES.RESPONSES);
    var lastRow = respSheet.getLastRow();
    if (lastRow >= 2) {
      var emails = respSheet.getRange(2, COL.EMAIL + 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < emails.length; i++) {
        if (normEmail_(cellToString_(emails[i][0])) === respondent.email) {
          throw new ApiError('ALREADY_SUBMITTED', 'A response has already been submitted with this email address. Thank you for taking part!');
        }
      }
    }

    var now = new Date();
    var tz = Session.getScriptTimeZone();
    var responseId = 'R-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();

    // Completion duration = server-recorded FORM_START → now (falls back to client clock if start not recorded).
    var startMs = Number(cache.get('start:' + sessionId) || '0');
    var durationSec = '';
    var durationSource = 'none';
    if (startMs && now.getTime() > startMs) {
      durationSec = Math.round((now.getTime() - startMs) / 1000);
      durationSource = 'server';
    } else if (isFinite(Number(payload.clientDurationSec)) && Number(payload.clientDurationSec) > 0) {
      durationSec = Math.min(Math.round(Number(payload.clientDurationSec)), 86400);
      durationSource = 'client';
    }

    var row = [
      responseId,
      Utilities.formatDate(now, tz, 'yyyy-MM-dd'),
      Utilities.formatDate(now, tz, 'HH:mm:ss'),
      durationSec === '' ? '' : String(durationSec)
    ];
    QUESTIONS.forEach(function (q) {
      var v = answers[q.id];
      row.push(q.type === 'multi' ? JSON.stringify(v || []) : safeCell_(v || ''));
    });
    row.push(safeCell_(respondent.name), safeCell_(respondent.email), safeCell_(respondent.country));

    appendRows_(respSheet, [row]);
    appendRows_(getSheet_(SHEET_NAMES.EVENTS), [[
      'E-' + Utilities.getUuid(), EVENT_TYPES.SUBMIT, now.toISOString(), sessionId, device, responseId,
      JSON.stringify({ durationSource: durationSource })
    ]]);
    SpreadsheetApp.flush();

    cache.put(dupKey, responseId, SESSION_TTL_SECONDS);
    cache.put('sub:' + sessionId, responseId, SESSION_TTL_SECONDS);
    invalidateDataCache_();
    return { responseId: responseId, duplicate: false, submittedAt: now.toISOString() };
  } finally {
    lock.releaseLock();
  }
}

function validateRespondent_(r) {
  var name = String(r.name || '').replace(/\s+/g, ' ').trim();
  var email = normEmail_(r.email);
  var country = String(r.country || '').trim();
  if (!name) throw new ApiError('VALIDATION', 'Please enter your name.');
  if (name.length > 120) throw new ApiError('VALIDATION', 'Name must be under 120 characters.');
  if (!email) throw new ApiError('VALIDATION', 'Please enter your email address.');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('VALIDATION', 'Please enter a valid email address.');
  if (COUNTRIES.indexOf(country) < 0) throw new ApiError('VALIDATION', 'Please select your country.');
  return { name: name, email: email, country: country };
}

function validateAnswers_(a) {
  var out = {};
  QUESTIONS.forEach(function (q) {
    var v = a[q.id];
    var label = 'Q' + q.id.slice(1);
    if (q.type === 'single') {
      if (v === undefined || v === null || v === '') {
        if (q.required) throw new ApiError('VALIDATION', label + ' is required.');
        out[q.id] = '';
      } else if (q.options.indexOf(v) < 0) {
        throw new ApiError('VALIDATION', label + ' has an invalid answer.');
      } else out[q.id] = v;
    } else if (q.type === 'multi') {
      if (!Array.isArray(v) || !v.length) {
        if (q.required) throw new ApiError('VALIDATION', label + ' requires at least one selection.');
        out[q.id] = [];
        return;
      }
      var seen = {};
      v.forEach(function (x) {
        if (q.options.indexOf(x) < 0) throw new ApiError('VALIDATION', label + ' has an invalid answer.');
        seen[x] = true;
      });
      var uniq = q.options.filter(function (o) { return seen[o]; }); // canonical order
      if (seen['None yet'] && uniq.length > 1) throw new ApiError('VALIDATION', '"None yet" cannot be combined with other selections in ' + label + '.');
      out[q.id] = uniq;
    } else {
      var t = (v === undefined || v === null) ? '' : String(v).replace(/\r\n/g, '\n').trim();
      if (t.length > MAX_TEXT_LENGTH) throw new ApiError('VALIDATION', label + ' must be under ' + MAX_TEXT_LENGTH + ' characters.');
      if (q.required && !t) throw new ApiError('VALIDATION', label + ' is required.');
      out[q.id] = t;
    }
  });
  return out;
}

// ───────────────────────────── Public: analytics events ─────────────────────────────

/** payload: { type, sessionId, device, metadata } */
function trackAnalyticsEvent(payload) {
  payload = payload || {};
  var type = String(payload.type || '');
  if (PUBLIC_EVENT_TYPES.indexOf(type) < 0) throw new ApiError('VALIDATION', 'Event type not permitted.');
  var sessionId = validSessionId_(payload.sessionId);
  var device = DEVICE_TYPES.indexOf(payload.device) >= 0 ? payload.device : 'unknown';
  var meta = {};
  if (payload.metadata && typeof payload.metadata === 'object') {
    if (isFinite(Number(payload.metadata.step))) meta.step = Math.max(0, Math.min(50, Math.round(Number(payload.metadata.step))));
    if (isFinite(Number(payload.metadata.answered))) meta.answered = Math.max(0, Math.min(14, Math.round(Number(payload.metadata.answered))));
  }

  var cache = CacheService.getScriptCache();
  if (type === EVENT_TYPES.ABANDON && cache.get('sub:' + sessionId)) return { recorded: false, reason: 'already_submitted' };
  if (type === EVENT_TYPES.ABANDON && !cache.get('ev:' + EVENT_TYPES.START + ':' + sessionId)) return { recorded: false, reason: 'not_started' };
  var dedupeKey = 'ev:' + type + ':' + sessionId;
  if (cache.get(dedupeKey)) return { recorded: false, reason: 'duplicate' };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new ApiError('BUSY', 'Busy, please retry.', true);
  try {
    if (cache.get(dedupeKey)) return { recorded: false, reason: 'duplicate' };
    var now = new Date();
    appendRows_(getSheet_(SHEET_NAMES.EVENTS), [[
      'E-' + Utilities.getUuid(), type, now.toISOString(), sessionId, device, '', Object.keys(meta).length ? JSON.stringify(meta) : ''
    ]]);
    SpreadsheetApp.flush();
    cache.put(dedupeKey, '1', type === EVENT_TYPES.VIEW ? VIEW_DEDUPE_SECONDS : SESSION_TTL_SECONDS);
    if (type === EVENT_TYPES.START) cache.put('start:' + sessionId, String(now.getTime()), SESSION_TTL_SECONDS);
    invalidateDataCache_();
  } finally {
    lock.releaseLock();
  }
  return { recorded: true };
}

function validSessionId_(s) {
  s = String(s || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(s)) throw new ApiError('VALIDATION', 'Invalid session.');
  return s;
}

// ───────────────────────────── Data access (cached) ─────────────────────────────

function invalidateDataCache_() {
  CacheService.getScriptCache().put('data:ver', String(Date.now()) + Math.random().toString(36).slice(2, 6), SESSION_TTL_SECONDS);
}

function cachedLoad_(name, loader) {
  var cache = CacheService.getScriptCache();
  var key = name + ':' + (cache.get('data:ver') || '0');
  var meta = cache.get(key + ':n');
  if (meta) {
    var keys = [];
    for (var i = 0; i < Number(meta); i++) keys.push(key + ':' + i);
    var got = cache.getAll(keys);
    var parts = keys.map(function (k) { return got[k]; });
    if (parts.every(function (p) { return typeof p === 'string'; })) {
      try { return JSON.parse(parts.join('')); } catch (e) { /* fall through to reload */ }
    }
  }
  var data = loader();
  var str = JSON.stringify(data);
  var size = 90000;
  var chunks = {};
  var n = Math.ceil(str.length / size) || 1;
  if (n <= 50) { // ~4.5 MB ceiling — beyond that, skip caching
    for (var j = 0; j < n; j++) chunks[key + ':' + j] = str.slice(j * size, (j + 1) * size);
    chunks[key + ':n'] = String(n);
    try { cache.putAll(chunks, DATA_CACHE_SECONDS); } catch (e) { /* cache is best effort */ }
  }
  return data;
}

function loadResponses_() {
  return cachedLoad_('responses', function () {
    var sh = getSheet_(SHEET_NAMES.RESPONSES);
    var last = sh.getLastRow();
    if (last < 2) return [];
    var tz = Session.getScriptTimeZone();
    return sh.getRange(2, 1, last - 1, RESPONSE_HEADERS.length).getValues()
      .filter(function (r) { return r[0] !== ''; })
      .map(function (r) {
        var date = r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd') : cellToString_(r[1]);
        var time = r[2] instanceof Date ? Utilities.formatDate(r[2], tz, 'HH:mm:ss') : cellToString_(r[2]);
        var answers = {};
        QUESTIONS.forEach(function (q, i) {
          var raw = cellToString_(r[4 + i]);
          if (q.type === 'multi') {
            var arr = [];
            try { arr = raw ? JSON.parse(raw) : []; } catch (e) { arr = raw.split(/\s*;\s*/).filter(String); }
            answers[q.id] = Array.isArray(arr) ? arr : [];
          } else answers[q.id] = raw;
        });
        var dur = cellToString_(r[3]);
        return {
          id: cellToString_(r[0]),
          date: date,
          time: time,
          submittedAt: date + 'T' + time,
          durationSec: dur === '' || !isFinite(Number(dur)) ? null : Number(dur),
          answers: answers,
          name: cellToString_(r[COL.NAME]),
          email: cellToString_(r[COL.EMAIL]),
          country: cellToString_(r[COL.COUNTRY])
        };
      });
  });
}

function loadEvents_() {
  return cachedLoad_('events', function () {
    var sh = getSheet_(SHEET_NAMES.EVENTS);
    var last = sh.getLastRow();
    if (last < 2) return [];
    var tz = Session.getScriptTimeZone();
    return sh.getRange(2, 1, last - 1, EVENT_HEADERS.length).getValues()
      .filter(function (r) { return r[0] !== ''; })
      .map(function (r) {
        var ts = r[2] instanceof Date ? r[2].toISOString() : cellToString_(r[2]);
        var d = new Date(ts);
        return {
          type: cellToString_(r[1]),
          ts: ts,
          date: isNaN(d.getTime()) ? '' : Utilities.formatDate(d, tz, 'yyyy-MM-dd'),
          sessionId: cellToString_(r[3]),
          device: cellToString_(r[4]) || 'unknown',
          responseId: cellToString_(r[5])
        };
      });
  });
}

// ───────────────────────────── Admin: responses ─────────────────────────────

function applyResponseFilters_(rows, q) {
  q = q || {};
  var from = q.from ? String(q.from) : '';
  var to = q.to ? String(q.to) : '';
  var search = String(q.search || '').trim().toLowerCase();
  var filters = (q.filters && typeof q.filters === 'object') ? q.filters : {};
  return rows.filter(function (r) {
    if (from && r.date < from) return false;
    if (to && r.date > to) return false;
    for (var qid in filters) {
      var wanted = filters[qid];
      if (!Array.isArray(wanted) || !wanted.length) continue;
      var v = qid === 'country' ? r.country : r.answers[qid];
      if (Array.isArray(v)) {
        if (!v.some(function (x) { return wanted.indexOf(x) >= 0; })) return false;
      } else if (wanted.indexOf(v) < 0) return false;
    }
    if (search) {
      var hay = [r.id, r.date, r.name, r.email, r.country];
      QUESTIONS.forEach(function (qq) { var v = r.answers[qq.id]; hay.push(Array.isArray(v) ? v.join(' ') : v); });
      if (hay.join(' \u0001 ').toLowerCase().indexOf(search) < 0) return false;
    }
    return true;
  });
}

function publicRow_(r) {
  return {
    id: r.id, date: r.date, time: r.time, submittedAt: r.submittedAt, durationSec: r.durationSec,
    status: 'Completed',
    name: r.name, email: r.email, country: r.country,
    answers: r.answers
  };
}

/** query: { page, pageSize, search, from, to, filters, sortKey, sortDir } */
function getSurveyResponses(query) {
  query = query || {};
  var rows = applyResponseFilters_(loadResponses_(), query);
  var key = String(query.sortKey || 'submittedAt');
  var dir = query.sortDir === 'asc' ? 1 : -1;
  rows = rows.slice().sort(function (a, b) {
    var x, y;
    if (key === 'name' || key === 'email' || key === 'country') { x = String(a[key] || '').toLowerCase(); y = String(b[key] || '').toLowerCase(); }
    else if (key === 'durationSec') { x = a.durationSec == null ? -1 : a.durationSec; y = b.durationSec == null ? -1 : b.durationSec; }
    else if (/^q\d+$/.test(key)) { x = [].concat(a.answers[key] || '').join(', ').toLowerCase(); y = [].concat(b.answers[key] || '').join(', ').toLowerCase(); }
    else { x = a.submittedAt; y = b.submittedAt; }
    if (x < y) return -1 * dir;
    if (x > y) return 1 * dir;
    return (a.submittedAt < b.submittedAt ? 1 : -1);
  });
  var pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 25));
  var total = rows.length;
  var pages = Math.max(1, Math.ceil(total / pageSize));
  var page = Math.max(1, Math.min(pages, Number(query.page) || 1));
  var countries = {};
  loadResponses_().forEach(function (r) { if (r.country) countries[r.country] = true; });
  return {
    total: total,
    totalAll: loadResponses_().length,
    page: page,
    pageSize: pageSize,
    pages: pages,
    countries: Object.keys(countries).sort(),
    rows: rows.slice((page - 1) * pageSize, page * pageSize).map(function (r) { return publicRow_(r); })
  };
}

function getResponseById(id) {
  id = String(id || '');
  var rows = loadResponses_();
  for (var i = 0; i < rows.length; i++) if (rows[i].id === id) {
    var device = 'unknown';
    loadEvents_().forEach(function (e) { if (e.type === EVENT_TYPES.SUBMIT && e.responseId === id) device = e.device; });
    var out = publicRow_(rows[i]);
    out.device = device;
    return out;
  }
  throw new ApiError('NOT_FOUND', 'Response not found.');
}

/** query: same filters as getSurveyResponses, plus optional ids[] — returns CSV text. */
function exportSurveyResponses(query) {
  query = query || {};
  var rows = applyResponseFilters_(loadResponses_(), query);
  if (Array.isArray(query.ids) && query.ids.length) {
    var set = {};
    query.ids.forEach(function (x) { set[String(x)] = true; });
    rows = rows.filter(function (r) { return set[r.id]; });
  }
  rows = rows.slice().sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  var header = ['Response ID', 'Name', 'Email', 'Country', 'Submission Date', 'Submission Time', 'Completion Duration (sec)', 'Status']
    .concat(QUESTIONS.map(function (q, i) { return 'Q' + (i + 1) + '. ' + q.text; }));
  var lines = [header];
  rows.forEach(function (r) {
    var line = [r.id, r.name, r.email, r.country, r.date, r.time, r.durationSec == null ? '' : r.durationSec, 'Completed'];
    QUESTIONS.forEach(function (q) { var v = r.answers[q.id]; line.push(Array.isArray(v) ? v.join('; ') : v); });
    lines.push(line);
  });
  var csv = lines.map(function (l) {
    return l.map(function (c) {
      var s = String(c == null ? '' : c);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
      return '"' + s.replace(/"/g, '""') + '"';
    }).join(',');
  }).join('\r\n');
  return { filename: 'alight-pilot-survey-responses-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') + '.csv', csv: csv, count: rows.length };
}

// ───────────────────────────── Admin: analytics ─────────────────────────────

function summarizeQuestion_(q, rows) {
  if (q.type === 'text') {
    var items = rows.filter(function (r) { return r.answers[q.id]; })
      .sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; })
      .map(function (r) { return { id: r.id, date: r.date, time: r.time, text: r.answers[q.id] }; });
    return { id: q.id, type: q.type, text: q.text, answered: items.length, total: rows.length, responses: items };
  }
  var counts = {};
  q.options.forEach(function (o) { counts[o] = 0; });
  var answered = 0, selections = 0;
  var trendMap = {};
  rows.forEach(function (r) {
    var v = r.answers[q.id];
    var list = Array.isArray(v) ? v : (v ? [v] : []);
    list = list.filter(function (x) { return x in counts; });
    if (!list.length) return; // unanswered: excluded from the denominator
    answered++;
    if (!trendMap[r.date]) { trendMap[r.date] = {}; q.options.forEach(function (o) { trendMap[r.date][o] = 0; }); }
    list.forEach(function (x) { counts[x]++; selections++; trendMap[r.date][x]++; });
  });
  return {
    id: q.id, type: q.type, text: q.text,
    answered: answered, total: rows.length, selections: selections,
    options: q.options.map(function (o) {
      return { label: o, count: counts[o], pct: answered ? round1_(counts[o] / answered * 100) : 0,
        shareOfSelections: selections ? round1_(counts[o] / selections * 100) : 0 };
    }),
    trend: Object.keys(trendMap).sort().map(function (d) { return { date: d, counts: trendMap[d] }; })
  };
}

/** query: { from, to, filters } */
function getResponseSummary(query) {
  var rows = applyResponseFilters_(loadResponses_(), query || {});
  return { totalResponses: rows.length, questions: QUESTIONS.map(function (q) { return summarizeQuestion_(q, rows); }) };
}

function eventsInRange_(events, q) {
  q = q || {};
  var from = q.from || '', to = q.to || '', device = q.device || '';
  return events.filter(function (e) {
    if (from && e.date < from) return false;
    if (to && e.date > to) return false;
    if (device && device !== 'all' && e.device !== device) return false;
    return true;
  });
}

function dateSpan_(from, to, fallbackDates) {
  var tz = Session.getScriptTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var sorted = fallbackDates.filter(String).sort();
  var start = from || sorted[0] || today;
  var end = to || today;
  if (end < start) end = start;
  var out = [];
  var d = new Date(start + 'T12:00:00Z');
  var guard = 0;
  while (guard++ < 400) {
    var s = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
    if (s > end) break;
    out.push(s);
    d = new Date(d.getTime() + 86400000);
  }
  if (out.length > 366) out = out.slice(out.length - 366);
  return out;
}

/** query: { from, to, device } */
function getFormPerformance(query) {
  query = query || {};
  var events = eventsInRange_(loadEvents_(), query);
  var sessions = { view: {}, start: {}, submit: {}, abandon: {} };
  var views = 0, starts = 0, submits = 0;
  var byDay = {};
  var byDevice = {};
  var submittedIds = {};
  events.forEach(function (e) {
    var day = byDay[e.date] || (byDay[e.date] = { date: e.date, views: 0, starts: 0, submissions: 0 });
    var dev = byDevice[e.device] || (byDevice[e.device] = { device: e.device, views: 0, starts: 0, submissions: 0 });
    if (e.type === EVENT_TYPES.VIEW) { views++; day.views++; dev.views++; }
    else if (e.type === EVENT_TYPES.START) { starts++; day.starts++; dev.starts++; }
    else if (e.type === EVENT_TYPES.SUBMIT) { submits++; day.submissions++; dev.submissions++; submittedIds[e.responseId] = true; sessions.submit[e.sessionId] = true; }
    else if (e.type === EVENT_TYPES.ABANDON) { sessions.abandon[e.sessionId] = true; }
  });
  var abandonSignals = Object.keys(sessions.abandon).filter(function (s) { return !sessions.submit[s]; }).length;

  var durations = loadResponses_().filter(function (r) { return submittedIds[r.id] && r.durationSec != null; })
    .map(function (r) { return r.durationSec; }).sort(function (a, b) { return a - b; });
  var avg = durations.length ? Math.round(durations.reduce(function (a, b) { return a + b; }, 0) / durations.length) : null;
  var median = durations.length ? durations[Math.floor((durations.length - 1) / 2)] : null;

  var span = dateSpan_(query.from, query.to, Object.keys(byDay));
  var series = span.map(function (d) { return byDay[d] || { date: d, views: 0, starts: 0, submissions: 0 }; });

  return {
    views: views,
    starts: starts,
    submissions: submits,
    completionRate: starts ? round1_(submits / starts * 100) : null,
    dropOffRate: starts ? round1_(Math.max(0, starts - submits) / starts * 100) : null,
    startRate: views ? round1_(starts / views * 100) : null,
    avgDurationSec: avg,
    medianDurationSec: median,
    durationSamples: durations.length,
    abandonSignals: abandonSignals,
    series: series,
    devices: DEVICE_TYPES.map(function (d) { return byDevice[d] || { device: d, views: 0, starts: 0, submissions: 0 }; })
      .filter(function (d) { return d.views || d.starts || d.submissions; })
  };
}

function getOverview_(query) {
  query = query || {};
  var perf = getFormPerformance({ from: query.from, to: query.to });
  var rows = applyResponseFilters_(loadResponses_(), { from: query.from, to: query.to });
  var countryCounts = {};
  rows.forEach(function (r) { var c = r.country || 'Not provided'; countryCounts[c] = (countryCounts[c] || 0) + 1; });
  var countries = Object.keys(countryCounts).map(function (c) {
    return { country: c, count: countryCounts[c], pct: rows.length ? round1_(countryCounts[c] / rows.length * 100) : 0 };
  }).sort(function (a, b) { return b.count - a.count || (a.country < b.country ? -1 : 1); });

  var hours = [];
  for (var h = 0; h < 24; h++) hours.push({ hour: h, submissions: 0 });
  rows.forEach(function (r) { var hh = Number(String(r.time).slice(0, 2)); if (hours[hh]) hours[hh].submissions++; });

  function favorable(qid, positives) {
    var s = summarizeQuestion_(QUESTIONS.filter(function (q) { return q.id === qid; })[0], rows);
    var n = 0;
    s.options.forEach(function (o) { if (positives.indexOf(o.label) >= 0) n += o.count; });
    return { id: qid, text: s.text, answered: s.answered, favorable: n, pct: s.answered ? round1_(n / s.answered * 100) : null, positives: positives };
  }
  var satisfaction = [
    favorable('q9', ['Definitely yes', 'Probably yes']),
    favorable('q10', ['Extremely likely', 'Very likely']),
    favorable('q11', ['Very disappointed']),
    favorable('q7', ['Somewhat comfortable', 'Very comfortable']),
    favorable('q8', ['Somewhat comfortable', 'Very comfortable'])
  ];

  var insights = [];
  if (rows.length) {
    var q1 = summarizeQuestion_(QUESTIONS[0], rows);
    var topQ1 = q1.options.slice().sort(function (a, b) { return b.count - a.count; })[0];
    if (topQ1 && topQ1.count) insights.push({ question: 'Q1', text: 'Most common review frequency: "' + topQ1.label + '" (' + topQ1.pct + '% of ' + q1.answered + ' respondents).' });
    var q3 = summarizeQuestion_(QUESTIONS[2], rows);
    var topQ3 = q3.options.filter(function (o) { return o.label !== 'None yet' && o.label !== 'Other'; }).sort(function (a, b) { return b.count - a.count; })[0];
    if (topQ3 && topQ3.count) insights.push({ question: 'Q3', text: 'Top value area: "' + topQ3.label + '", selected by ' + topQ3.pct + '% of respondents.' });
    var q4 = summarizeQuestion_(QUESTIONS[3], rows);
    var changed = q4.options.filter(function (o) { return o.label.indexOf('Yes') === 0; }).reduce(function (a, o) { return a + o.count; }, 0);
    if (q4.answered) insights.push({ question: 'Q4', text: round1_(changed / q4.answered * 100) + '% changed their own behavior at least once based on Instill insights.' });
    if (satisfaction[0].pct != null) insights.push({ question: 'Q9', text: satisfaction[0].pct + '% would definitely or probably continue using Instill beyond the pilot.' });
    if (satisfaction[2].pct != null) insights.push({ question: 'Q11', text: satisfaction[2].pct + '% would be very disappointed if they could no longer use Instill.' });
    var texts = rows.filter(function (r) { return r.answers.q12 || r.answers.q13 || r.answers.q14; }).length;
    insights.push({ question: 'Q12–Q14', text: texts + ' of ' + rows.length + ' respondents left written feedback.' });
  }

  return {
    totals: {
      views: perf.views, starts: perf.starts, submissions: perf.submissions,
      completionRate: perf.completionRate, avgDurationSec: perf.avgDurationSec, responses: rows.length
    },
    series: perf.series,
    hourly: hours,
    satisfaction: satisfaction,
    countries: countries,
    insights: insights,
    recent: rows.slice().sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; }).slice(0, 6)
      .map(function (r) { return publicRow_(r); }),
    generatedAt: nowIso_()
  };
}

// ───────────────────────────── Helpers ─────────────────────────────

function appendRows_(sheet, rows) {
  if (!rows.length) return;
  var start = sheet.getLastRow() + 1;
  var needed = start + rows.length - 1 - sheet.getMaxRows();
  if (needed > 0) sheet.insertRowsAfter(sheet.getMaxRows(), needed + 200);
  sheet.getRange(start, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
}

/** Prevents user text from being interpreted as a spreadsheet formula. */
function safeCell_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function cellToString_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  var s = String(v);
  if (/^'[=+\-@]/.test(s)) s = s.slice(1);
  return s;
}

function nowIso_() { return new Date().toISOString(); }
function round1_(x) { return Math.round(x * 10) / 10; }
