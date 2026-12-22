// Online duel: the connection to the other player. A small relay (server/) passes messages between the two phones.
// Both run the same clock: `now()` is the host's clock, worked out from ping times, so lights and lap times agree.
// Address of the relay. Empty = no server yet, and the duel is left out of the menu. (?duelserver=ws://localhost:8871 for tests.)
const LIVE = 'wss://gp-duel.gp-duel-server.workers.dev';
const test = new URLSearchParams(location.search).get('duelserver');
export const DUEL_SERVER = test && /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(test) ? test : LIVE;
const ABC = 'ABCDEFGHJKLMNPRSTUVWXYZ';                        // no I, O or Q
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const rand = n => crypto.getRandomValues(new Uint32Array(n));
const GIVE_UP = 15000;                                        // a lost connection is tried again for this long

// on: { state(s, detail), msg(m) }   states: 'waiting' | 'ready' | 'lost' | 'back' | 'gone' | 'failed'
export function connect(code, on) {
  const host = !code, id = [...rand(4)].map(v => v.toString(36)).join('').padEnd(8, '0');
  let ws = null, dead = false, joined = false, tries = 0, off = 0, best = [], heard = 0, lostAt = 0, peer = false, frozen = false, timer = 0;
  const newCode = () => [...rand(4)].map(v => ABC[v % ABC.length]).join('');
  if (host) code = newCode();
  setTimeout(() => { if (!joined && !dead) fail('Could not reach the duel server.'); }, 12000);
  const raw = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
  const fail = why => { if (dead) return; stop(); on.state('failed', why); };
  const lost = () => { if (!lostAt) { lostAt = Date.now(); on.state('lost'); } };
  function stop() { dead = true; clearInterval(timer); try { ws?.close(4000); } catch (e) { /* not open */ } }
  function open() {
    if (dead) return;
    const w = ws = new WebSocket(`${DUEL_SERVER}/r/${code}?id=${id}${host ? '&new=1' : ''}`);
    w.onmessage = e => {
      if (w !== ws || dead) return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'in') { joined = true; if (m.peer) hello(); else on.state('waiting'); return; }
      if (m.t === 'peer') {
        if (m.on) hello(); else if (m.bye) { peer = false; lostAt = 0; on.state('gone'); } else if (peer) lost();
        return;
      }
      heard = Date.now();
      if (lostAt) { lostAt = 0; on.state('back'); }
      if (m.t === 'ping') { raw({ t: 'pong', a: m.a, b: Date.now() }); return; }
      if (m.t === 'pong') {
        const rtt = Date.now() - m.a; if (!(rtt >= 0 && rtt < 5000) || !Number.isFinite(m.b)) return;
        best.push({ rtt, off: m.b - (m.a + rtt / 2) }); if (best.length > 12) best.shift();
        if (!host && !frozen) off = best.reduce((p, q) => q.rtt < p.rtt ? q : p).off;
        return;
      }
      on.msg(m);
    };
    w.onclose = e => {
      if (w !== ws || dead) return;
      if (!joined) {                                          // never got in
        if (e.code === 4401 && ++tries < 6) { code = newCode(); open(); return; }
        fail(e.code === 4404 ? 'No race with that code.' : e.code === 4403 ? 'That race already has two drivers.' : 'Could not reach the duel server.'); return;
      }
      if (e.code === 4408) { fail('Connected from somewhere else.'); return; }
      if (e.code === 4429) { fail('Connection closed by the server.'); return; }
      lost(); setTimeout(() => { if (w === ws) open(); }, 1000);
    };
  }
  function hello() {
    peer = true; heard = Date.now(); if (lostAt) { lostAt = 0; on.state('back'); }
    for (let k = 0; k < 6; k++) setTimeout(() => raw({ t: 'ping', a: Date.now() }), k * 150);
    on.state('ready');
  }
  timer = setInterval(() => {
    if (peer) raw({ t: 'ping', a: Date.now() });
    if (peer && !lostAt && Date.now() - heard > 6000) lost();
    if (lostAt && Date.now() - lostAt > GIVE_UP) { lostAt = 0; peer = false; if (ws?.readyState === 1) on.state('gone'); else fail('The connection was lost.'); }
  }, 2000);
  open();
  return {
    host, get joined() { return joined; }, get code() { return code; }, send: raw, now: () => Date.now() + off, close: stop,
    get rtt() { return best.length ? Math.min(...best.map(b => b.rtt)) : 0; }, get peer() { return peer; },
    freeze(v) { frozen = v; },                               // no clock steps in the middle of a race
  };
}
