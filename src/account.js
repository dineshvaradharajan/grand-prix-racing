// Player accounts: the log in / sign up page in front of the game. The server (server/) keeps the username and a
// salted password hash; this browser keeps only the log-in token. Settings, saves and records stay in the browser.
import { DUEL_SERVER } from './net.js?v=2';

// Turn on once the server with the accounts (server/) is deployed: before that nobody could get past the page.
// (Always on with a local test server, ?duelserver=ws://localhost:8871.)
const LIVE = false;
export const ACCOUNTS = !!DUEL_SERVER && (LIVE || DUEL_SERVER.startsWith('ws:'));
const API = DUEL_SERVER.replace(/^ws/, 'http') + '/auth/', KEY = 'gp-login';
let memory = null;                                            // private mode: logged in until the page closes
const read = () => { try { return localStorage.getItem(KEY) || memory; } catch (e) { return memory; } };
const write = t => { memory = t; try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };
async function call(what, body, token) {
  const r = await fetch(API + what, { method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  let d = {}; try { d = await r.json(); } catch (e) { /* not from our server */ }
  return { status: r.status, ok: r.ok, ...d };
}

// onUser(name) runs on every change of player. ended() is called when the saved log-in is no longer valid.
export function makeAccount({ onUser }) {
  const $ = id => document.getElementById(id), box = $('login'), form = $('liForm');
  let up = false, busy = false, done = null;
  const user = () => (read() || '').split('.')[0];
  function mode(signup) {
    up = signup; $('liIn').classList.toggle('on', !up); $('liUp').classList.toggle('on', up);
    $('liIn').ariaPressed = !up; $('liUp').ariaPressed = up;
    $('liGo').textContent = up ? 'SIGN UP' : 'LOG IN'; $('liPass').autocomplete = up ? 'new-password' : 'current-password';
    $('liHint').textContent = up ? 'Username: 3 to 16 letters, numbers or _, not your real name. Password: at least 8 characters, and not one you use elsewhere. There is no way to reset it, so keep it safe.' : 'New here? Tap SIGN UP to make an account.';
    $('liErr').textContent = '';
  }
  $('liIn').onclick = () => mode(false); $('liUp').onclick = () => mode(true);
  $('liShow').onclick = () => { const p = $('liPass'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; $('liShow').textContent = on ? 'HIDE' : 'SHOW'; };
  box.addEventListener('keydown', e => e.stopPropagation());   // typing here must not drive the game or press menu buttons
  form.onsubmit = async e => {
    e.preventDefault(); if (busy) return;
    const u = $('liUser').value.trim(), p = $('liPass').value, bad = t => { $('liErr').textContent = t; };
    if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) return bad('A username is 3 to 16 letters, numbers or _.');
    if (p.length < 8) return bad(up ? 'The password needs at least 8 characters.' : 'Wrong username or password.');
    busy = true; $('liGo').disabled = true; bad(''); $('liGo').textContent = 'ONE MOMENT…';
    let r = null; try { r = await call(up ? 'signup' : 'login', { user: u, pass: p }); } catch (x) { /* no connection */ }
    busy = false; $('liGo').disabled = false; $('liGo').textContent = up ? 'SIGN UP' : 'LOG IN';
    if (!r?.ok || !r.token) return bad(r?.error || 'Could not reach the server. Check your connection and try again.');
    write(r.token); $('liPass').value = ''; $('liPass').type = 'password'; $('liShow').textContent = 'SHOW'; document.activeElement?.blur?.();
    box.classList.add('hidden'); onUser(user()); const f = done; done = null; f?.();
  };
  function ask(then, why = '') {
    done = then; mode(false); $('liErr').textContent = why; $('liPass').value = ''; box.classList.remove('hidden');
  }
  return {
    get user() { return user(); },
    // Runs `then` once somebody is logged in: at once with a saved log-in. That one is checked in the background, so
    // the game still opens without a connection; ended() is called if the server says it is no longer valid.
    enter(then, ended) {
      if (!ACCOUNTS) { $('who').classList.add('hidden'); then(); return; }
      const t = read(); if (!t) { ask(then); return; }
      onUser(user()); then();
      call('me', null, t).then(r => { if (r.status === 401 && read() === t) { write(null); ended(); } }, () => { /* offline */ });
    },
    ask,
    logout() { const t = read(); write(null); if (t) call('logout', null, t).catch(() => { /* offline: this browser has forgotten it anyway */ }); },
  };
}
