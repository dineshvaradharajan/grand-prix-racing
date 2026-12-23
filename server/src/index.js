// Two jobs: player accounts (sign up, log in) and the relay for the online duel.
//
// Accounts: one Durable Object per username, holding only a salted password hash and the hashes of that player's log-ins.
//   POST /auth/signup | /auth/login  { user, pass }  → { user, token }
//   POST /auth/me | /auth/logout     Authorization: Bearer <token>
// Errors come back as { error } with a sentence that can be shown to the player.
//
// Relay for the online duel. A room (one Durable Object per four-letter code) holds at most two sockets and passes each
// message on to the other player. Nothing is stored: a room exists only while somebody is connected to it.
//   wss://…/r/CODE?id=<random client id>[&new=1]     new=1 opens the room, without it the room must exist
// Server → client: {t:'in', slot, peer} on joining, {t:'peer', on} when the other player comes or goes.
// Close codes: 4401 code already taken, 4403 room full, 4404 no such room, 4408 replaced by a newer connection, 4429 too many messages.
import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

const ORIGINS = /^https:\/\/dineshvaradharajan\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_LEN = 1500, MAX_RATE = 60;                 // characters a message, messages a second per player

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/auth/')) return auth(req, env, u.pathname.slice(6));
    const m = u.pathname.match(/^\/r\/([A-Z]{4})$/);
    if (!m) return new Response('Grand Prix Racing duel server', { status: u.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!ORIGINS.test(req.headers.get('Origin') || '')) return new Response('Forbidden', { status: 403 });
    if (!/^[a-z0-9]{8,40}$/.test(u.searchParams.get('id') || '')) return new Response('Bad id', { status: 400 });
    return env.ROOMS.getByName(m[1]).fetch(req);
  },
};

// ── accounts ──
const USER = /^[A-Za-z0-9_]{3,16}$/, PASS_MIN = 8, PASS_MAX = 100, DAY = 864e5, SESSION = 90 * DAY, MAX_SESSIONS = 10;
const TRIES = 8, LOCK = 15 * 60e3;                   // wrong passwords in a row, then a pause
const err = (status, error) => ({ status, error });

async function auth(req, env, what) {
  const origin = req.headers.get('Origin') || '';
  if (!ORIGINS.test(origin)) return new Response('Forbidden', { status: 403 });
  const cors = { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Cache-Control': 'no-store' };
  if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' } });
  const reply = r => Response.json(r.error ? { error: r.error } : r, { status: r.status || 200, headers: cors });
  if (req.method !== 'POST') return reply(err(405, 'POST only'));
  if (what === 'me' || what === 'logout') {
    const [user, key] = (req.headers.get('Authorization') || '').replace(/^Bearer /, '').split('.');
    if (!USER.test(user) || !/^[a-f0-9]{64}$/.test(key || '')) return reply(err(401, 'Please log in.'));
    return reply(await env.ACCOUNTS.getByName(user.toLowerCase())[what](key));
  }
  if (what !== 'signup' && what !== 'login') return reply(err(404, 'Not found'));
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (!(await env.AUTH_LIMIT.limit({ key: ip })).success) return reply(err(429, 'Too many tries. Wait a minute and try again.'));
  const text = await req.text(); let b = null;
  try { if (text.length < 1000) b = JSON.parse(text); } catch (e) { /* not JSON */ }
  const user = b?.user, pass = b?.pass;
  if (typeof user !== 'string' || !USER.test(user)) return reply(err(400, 'A username is 3 to 16 letters, numbers or _.'));
  if (typeof pass !== 'string' || pass.length < PASS_MIN || pass.length > PASS_MAX) return reply(what === 'login' ? err(401, 'Wrong username or password.') : err(400, `A password needs ${PASS_MIN} to ${PASS_MAX} characters.`));
  if (pass.toLowerCase() === user.toLowerCase()) return reply(err(400, 'The password cannot be the username.'));
  return reply(await env.ACCOUNTS.getByName(user.toLowerCase())[what](user, pass));
}
const sha = s => createHash('sha256').update(s).digest('hex');
const hash = (pass, salt) => new Promise((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 5 }, (e, k) => e ? no(e) : ok(k)));

export class Account extends DurableObject {
  async open(user) {                                 // a new log-in: only its hash is kept, the oldest of many are dropped
    const key = randomBytes(32).toString('hex'), now = Date.now();
    const list = ((await this.ctx.storage.get('sessions')) || []).filter(s => s.until > now).slice(1 - MAX_SESSIONS);
    list.push({ h: sha(key), until: now + SESSION }); await this.ctx.storage.put('sessions', list);
    return { user, token: `${user}.${key}` };
  }
  async signup(user, pass) {
    const taken = err(409, 'That username is taken. Pick another one.');
    if (await this.ctx.storage.get('user')) return taken;
    const salt = randomBytes(16), h = await hash(pass, salt);
    // two sign-ups at the same moment: the first one stored keeps the name
    const mine = await this.ctx.storage.transaction(async t => { if (await t.get('user')) return false; await t.put('user', { name: user, salt: salt.toString('hex'), hash: h.toString('hex'), made: Date.now() }); return true; });
    return mine ? this.open(user) : taken;
  }
  async login(user, pass) {
    const wrong = err(401, 'Wrong username or password.'), a = await this.ctx.storage.get('user');
    if (!a) return wrong;
    const f = (await this.ctx.storage.get('fails')) || { n: 0, at: 0 }, now = Date.now();
    if (f.n >= TRIES && now - f.at < LOCK) return err(429, 'Too many wrong passwords. Try again in 15 minutes.');
    // counted before checking, so that many guesses at once cannot slip past the limit
    await this.ctx.storage.put('fails', { n: f.n >= TRIES ? 1 : f.n + 1, at: now });
    if (!timingSafeEqual(await hash(pass, Buffer.from(a.salt, 'hex')), Buffer.from(a.hash, 'hex'))) return wrong;
    await this.ctx.storage.delete('fails');
    return this.open(a.name);
  }
  async me(key) {
    const h = sha(key), s = ((await this.ctx.storage.get('sessions')) || []).find(q => q.h === h && q.until > Date.now());
    return s ? { user: (await this.ctx.storage.get('user')).name } : err(401, 'Please log in again.');
  }
  async logout(key) {
    const h = sha(key), list = await this.ctx.storage.get('sessions');
    if (list) await this.ctx.storage.put('sessions', list.filter(q => q.h !== h));
    return { ok: true };
  }
}

export class DuelRoom extends DurableObject {
  rate = new Map();
  // the sockets still in the room (attachment: { id, slot, mate: id of the player they were paired with })
  live(except) { return this.ctx.getWebSockets().filter(w => w !== except && w.readyState === WebSocket.OPEN && !w.deserializeAttachment()?.out); }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* closing */ } }

  fetch(req) {
    const q = new URL(req.url).searchParams, id = q.get('id'), fresh = q.has('new');
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    const refuse = (code, why) => { ws.serializeAttachment({ out: true }); ws.close(code, why); return new Response(null, { status: 101, webSocket: client }); };
    let slot = null;
    for (const old of this.live(ws)) {                 // the same player again (a dropped connection): take their place
      const a = old.deserializeAttachment(); if (a?.id !== id) continue;
      slot = a.slot; old.serializeAttachment({ out: true }); old.close(4408, 'replaced');
    }
    const other = this.live(ws)[0], o = other?.deserializeAttachment();
    if (slot === null) {
      if (other && fresh && o.mate !== id) return refuse(4401, 'taken');
      if (!other && !fresh) return refuse(4404, 'no room');
      if (this.live(ws).length > 1 || o?.mate && o.mate !== id) return refuse(4403, 'full');   // (a dropped player's seat is kept)
      slot = other ? 1 - o.slot : 0;
    }
    ws.serializeAttachment({ id, slot, mate: o?.id || null });
    if (other) { other.serializeAttachment({ ...o, mate: id }); this.send(other, { t: 'peer', on: true }); }
    this.send(ws, { t: 'in', slot, peer: !!other });
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    if (ws.deserializeAttachment()?.out || typeof msg !== 'string' || msg.length > MAX_LEN) return;
    const sec = Math.floor(Date.now() / 1000), r = this.rate.get(ws);
    if (r?.sec === sec) { if (++r.n > MAX_RATE) { if (r.n > MAX_RATE * 5) ws.close(4429, 'too many messages'); return; } } else this.rate.set(ws, { sec, n: 1 });
    for (const o of this.live(ws)) this.send(o, msg);
  }

  left(ws, bye) {
    const a = ws.deserializeAttachment(); this.rate.delete(ws);
    if (!a || a.out) return;
    ws.serializeAttachment({ out: true });
    for (const o of this.live(ws)) {
      if (bye) o.serializeAttachment({ ...o.deserializeAttachment(), mate: null });     // left on purpose: the seat is free
      this.send(o, { t: 'peer', on: false, bye });
    }
  }
  webSocketClose(ws, code) { this.left(ws, code === 4000); try { ws.close(); } catch (e) { /* already closed */ } }
  webSocketError(ws) { this.left(ws, false); }
}
