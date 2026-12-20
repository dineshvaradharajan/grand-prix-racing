// Relay for the online duel. A room (one Durable Object per four-letter code) holds at most two sockets and passes each
// message on to the other player. Nothing is stored: a room exists only while somebody is connected to it.
//   wss://…/r/CODE?id=<random client id>[&new=1]     new=1 opens the room, without it the room must exist
// Server → client: {t:'in', slot, peer} on joining, {t:'peer', on} when the other player comes or goes.
// Close codes: 4401 code already taken, 4403 room full, 4404 no such room, 4408 replaced by a newer connection, 4429 too many messages.
import { DurableObject } from 'cloudflare:workers';

const ORIGINS = /^https:\/\/dineshvaradharajan\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_LEN = 1500, MAX_RATE = 60;                 // characters a message, messages a second per player

export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = u.pathname.match(/^\/r\/([A-Z]{4})$/);
    if (!m) return new Response('Grand Prix Racing duel server', { status: u.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!ORIGINS.test(req.headers.get('Origin') || '')) return new Response('Forbidden', { status: 403 });
    if (!/^[a-z0-9]{8,40}$/.test(u.searchParams.get('id') || '')) return new Response('Bad id', { status: 400 });
    return env.ROOMS.getByName(m[1]).fetch(req);
  },
};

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
