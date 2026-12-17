/**
 * Local Apps Script emulator — DEVELOPMENT AND TESTING ONLY.
 *
 * Runs ../apps-script/Code.gs unmodified inside a Node VM with in-memory
 * stand-ins for SpreadsheetApp, CacheService, LockService, PropertiesService,
 * Utilities, Session and ContentService. Sheet data persists to .data/db.json.
 * Production uses the real Apps Script Web App + Google Sheets.
 *
 *   DEV_ADMIN_EMAIL=admin@example.com DEV_ADMIN_PASSWORD='change-me-please' node server.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DEV_DATA_DIR || path.join(here, '.data');
const PORT = Number(process.env.PORT || 8787);
const TZ = 'Asia/Kolkata';
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PROPS_FILE = path.join(DATA_DIR, 'props.json');

// ── persistent state ──
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : { sheets: [{ name: 'Sheet1', rows: [], maxRows: 1000, maxCols: 26 }] };
let props = fs.existsSync(PROPS_FILE) ? JSON.parse(fs.readFileSync(PROPS_FILE, 'utf8')) : {};
const save = () => { fs.writeFileSync(DB_FILE, JSON.stringify(db)); fs.writeFileSync(PROPS_FILE, JSON.stringify(props, null, 1)); };
let offsetMs = 0; // per-request clock offset (x-dev-now header) for seeding history in tests

// ── Spreadsheet emulation ──
class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.data.rows[this.r - 1 + i] || [];
      const line = [];
      for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; line.push(v === undefined || v === null ? '' : v); }
      out.push(line);
    }
    return out;
  }
  setValues(values) {
    if (values.length !== this.nr || values.some((r) => r.length !== this.nc)) throw new Error('setValues: dimensions do not match range');
    if (this.r - 1 + this.nr > this.sheet.data.maxRows) throw new Error('Range out of bounds');
    const rows = this.sheet.data.rows;
    for (let i = 0; i < this.nr; i++) {
      const ri = this.r - 1 + i;
      while (rows.length <= ri) rows.push([]);
      for (let j = 0; j < this.nc; j++) {
        let v = values[i][j];
        // Sheets strips a leading apostrophe (quote prefix) and stores the literal text.
        if (typeof v === 'string' && v.startsWith("'")) v = v.slice(1);
        rows[ri][this.c - 1 + j] = v === undefined || v === null ? '' : (typeof v === 'number' || typeof v === 'boolean' ? String(v) : v);
      }
    }
    return this;
  }
  setNumberFormat() { return this; } setFontWeight() { return this; } setBackground() { return this; } setFontColor() { return this; }
}
class Sheet {
  constructor(data) { this.data = data; }
  getName() { return this.data.name; }
  getLastRow() { const r = this.data.rows; for (let i = r.length - 1; i >= 0; i--) if ((r[i] || []).some((v) => v !== '' && v != null)) return i + 1; return 0; }
  getMaxRows() { return this.data.maxRows; }
  getMaxColumns() { return this.data.maxCols; }
  insertRowsAfter(_after, n) { this.data.maxRows += n; }
  insertColumnsAfter(_after, n) { this.data.maxCols += n; }
  getRange(r, c, nr = 1, nc = 1) { if (r < 1 || c < 1) throw new Error('bad range'); return new Range(this, r, c, nr, nc); }
  setFrozenRows() {}
}
const ss = {
  getSheetByName: (n) => { const d = db.sheets.find((s) => s.name === n); return d ? new Sheet(d) : null; },
  insertSheet: (n) => { const d = { name: n, rows: [], maxRows: 1000, maxCols: 26 }; db.sheets.push(d); return new Sheet(d); },
  getSheets: () => db.sheets.map((d) => new Sheet(d)),
  deleteSheet: (s) => { db.sheets = db.sheets.filter((d) => d !== s.data); }
};

// ── Cache emulation (TTL in seconds, max 6h) ──
const cacheStore = new Map();
const now = () => Date.now() + offsetMs;
const cache = {
  get: (k) => { const e = cacheStore.get(k); if (!e) return null; if (e.exp < now()) { cacheStore.delete(k); return null; } return e.v; },
  put: (k, v, ttl = 600) => { if (String(v).length > 100 * 1024) throw new Error('Argument too large'); cacheStore.set(k, { v: String(v), exp: now() + Math.min(ttl, 21600) * 1000 }); },
  remove: (k) => cacheStore.delete(k),
  getAll: (keys) => { const o = {}; keys.forEach((k) => { const v = cache.get(k); if (v !== null) o[k] = v; }); return o; },
  putAll: (obj, ttl) => Object.entries(obj).forEach(([k, v]) => cache.put(k, v, ttl))
};

// ── Utilities ──
const toBuf = (x) => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(Int8Array.from(x).buffer));
const toSigned = (buf) => Array.from(new Int8Array(buf.buffer, buf.byteOffset, buf.length));
const pad = (n, w = 2) => String(n).padStart(w, '0');
const Utilities = {
  DigestAlgorithm: { SHA_256: 'sha256' },
  getUuid: () => crypto.randomUUID(),
  sleep: () => {},
  computeDigest: (alg, v) => toSigned(crypto.createHash(alg).update(toBuf(v)).digest()),
  computeHmacSha256Signature: (v, k) => toSigned(crypto.createHmac('sha256', toBuf(k)).update(toBuf(v)).digest()),
  base64EncodeWebSafe: (v) => toBuf(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
  base64DecodeWebSafe: (s) => toSigned(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
  newBlob: (v) => ({ getBytes: () => toSigned(toBuf(v)), getDataAsString: () => toBuf(v).toString('utf8') }),
  base64Decode: (s) => toSigned(Buffer.from(s, 'base64')),
  formatDate: (date, tz, fmt) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(date).map((x) => [x.type, x.value]));
    return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
  }
};

// Clock that honours the dev offset (lets tests create history on past dates).
const RealDate = Date;
class DevDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(RealDate.now() + offsetMs); else super(...a); }
  static now() { return RealDate.now() + offsetMs; }
}

const context = vm.createContext({
  console, JSON, Math, Object, Array, String, Number, Boolean, RegExp, Error, isFinite, isNaN, parseInt, parseFloat,
  Date: DevDate,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush: () => save() },
  CacheService: { getScriptCache: () => cache },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
      setProperties: (o) => Object.entries(o).forEach(([k, v]) => { props[k] = String(v); }),
      deleteProperty: (k) => { delete props[k]; },
      getProperties: () => ({ ...props })
    })
  },
  Utilities,
  // E-mail is not really sent in development; messages are appended to .data/mail.log instead.
  MailApp: {
    getRemainingDailyQuota: () => 100,
    sendEmail: (msg) => {
      fs.appendFileSync(path.join(DATA_DIR, 'mail.log'), JSON.stringify({ at: new Date().toISOString(), to: msg.to, subject: msg.subject, body: msg.body }) + '\n');
      // Preview of the last e-mail with inline images embedded, viewable in a browser.
      let html = msg.htmlBody || '';
      for (const [cid, blob] of Object.entries(msg.inlineImages || {})) html = html.split(`cid:${cid}`).join(`data:image/png;base64,${toBuf(blob.getBytes()).toString('base64')}`);
      fs.writeFileSync(path.join(DATA_DIR, 'mail-last.html'), html);
    }
  },
  Session: { getScriptTimeZone: () => TZ },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }) }
});
vm.runInContext(fs.readFileSync(path.join(here, '../apps-script/Code.gs'), 'utf8'), context, { filename: 'Code.gs' });

// One-time setup, mirroring the manual steps in DEPLOYMENT.md
if (!db.sheets.some((s) => s.name === 'Survey Responses')) { context.initializeSpreadsheet(); save(); }
if (!props.ADMIN_PASSWORD_HASH) {
  props.ADMIN_EMAIL = process.env.DEV_ADMIN_EMAIL || 'admin@example.com';
  props.ADMIN_PASSWORD = process.env.DEV_ADMIN_PASSWORD || 'instill-dev-password';
  context.setupAdmin();
  save();
  console.log(`[dev-backend] admin configured: ${props.ADMIN_EMAIL}`);
}

const server = http.createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(body); };
  if (req.method === 'GET') return send(200, context.doGet().getContent());
  if (req.method !== 'POST') return send(405, '{}');
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy(); });
  req.on('end', () => {
    offsetMs = Number(req.headers['x-dev-offset-ms'] || 0);
    try {
      const out = context.doPost({ postData: { contents: body } }).getContent();
      save();
      send(200, out);
    } finally { offsetMs = 0; }
  });
});
server.listen(PORT, () => console.log(`[dev-backend] Apps Script emulator on http://localhost:${PORT}`));
