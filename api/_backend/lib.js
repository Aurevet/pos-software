// HTTP helpers, signed session cookies, time-zone helpers.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { databaseUrl } = require('./db');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (message, status = 400) => {
  throw new HttpError(status, message);
};

// ---------------------------------------------------------------- request / response
async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return safeJson(req.body);
    if (Buffer.isBuffer(req.body)) return safeJson(req.body.toString('utf8'));
    return req.body;
  }
  if (req.method === 'GET' || req.method === 'HEAD') return {};
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return safeJson(Buffer.concat(chunks).toString('utf8'));
}
function safeJson(text) {
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
}
function send(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}
function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function isHttps(req) {
  return (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || !!(req.socket && req.socket.encrypted);
}
function cookieHeader(req, name, value, maxAgeSeconds) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (isHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

// ---------------------------------------------------------------- signed tokens
let cachedSecret = null;
function secret() {
  if (cachedSecret) return cachedSecret;
  if (process.env.SESSION_SECRET) return (cachedSecret = process.env.SESSION_SECRET);
  const url = databaseUrl();
  if (url) {
    // Stable across serverless instances without extra setup; the database
    // URL is itself a secret. Set SESSION_SECRET to rotate sessions.
    return (cachedSecret = crypto.createHash('sha256').update('simplepos-session|' + url).digest('hex'));
  }
  const file = path.join(__dirname, '..', '..', '.data', 'session-secret');
  try {
    cachedSecret = fs.readFileSync(file, 'utf8').trim();
  } catch (e) {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, cachedSecret);
  }
  return cachedSecret;
}
const b64 = (s) => Buffer.from(s).toString('base64url');
function signToken(payload) {
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  const a = Buffer.from(sig || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------- time
const validTz = (tz) => {
  if (typeof tz !== 'string' || !tz) return false; // Intl treats undefined as "default zone"
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch (e) {
    return false;
  }
};
// Wall-clock time in a time zone, as "YYYY-MM-DD HH:MM:SS".
function nowIn(tz, date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: validTz(tz) ? tz : 'UTC',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}
const todayIn = (tz) => nowIn(tz).slice(0, 10);
const validDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// ---------------------------------------------------------------- misc
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const str = (v, max = 1000) => String(v ?? '').trim().slice(0, max);
const bool = (v) => v === true || v === 1 || v === '1' || v === 'true';
const id = (v) => (v === null || v === undefined ? null : String(v));

module.exports = { HttpError, fail, readBody, send, parseCookies, cookieHeader, signToken, verifyToken, nowIn, todayIn, validTz, validDate, r2, str, bool, id };
