// Menu flow: a main menu, then one screen per setup step (team → circuit → race → assists), plus a separate options screen.
import { teamLogo, CODES } from './logos.js?v=2';
const $ = id => document.getElementById(id);

const MODES = ['GRAND PRIX WEEKEND', 'QUICK RACE', 'CHAMPIONSHIP', 'CAREER', 'WATCH A RACE', 'TIME TRIAL'];
const STEPS = [
  { id: 'scrTeam', crumb: 'TEAM', title: 'TEAM & DRIVER' },
  { id: 'scrTrack', crumb: 'CIRCUIT', title: 'SELECT CIRCUIT' },
  { id: 'scrRace', crumb: 'RACE', title: 'RACE SETTINGS' },
  { id: 'scrAssist', crumb: 'ASSISTS', title: 'DRIVING ASSISTS' },
];
const TRACK_NOTES = [
  'Fast, flowing parkland lap with long straights.',
  'Tight, twisting hill circuit. Brakes and patience.',
  'Sunset street circuit around the docks.',
  'Wide desert track with big braking zones.',
  'Quick lakeside lap through the woods, with a tight hairpin by the water.',
  'Mountain circuit: long fast curves and cold air. High wing helps.',
  'City streets at dusk under neon lights. Tight and unforgiving.',
  'The longest lap: huge straights through red rock. Low wing country.',
  'Seaside track with the longest straight of the season.',
  'Old-school autumn forest track. Flowing and narrow-feeling.',
  'The shortest lap: a quick blast through green parkland.',
  'Long and technical, with deep hairpins between the hills.',
  'Evening race on the edge of the desert. Two big straights.',
  'Blossom trees and endless left-right flicks.',
  'Autumn colours, one long run down to the far hairpin.',
  'Grey skies and fast, rolling curves.',
  'Short street circuit after dark. No room for mistakes.',
  'Sun, sea air and a long full-throttle start straight.',
  'A giant lap across the plains with a faraway hairpin.',
  'Cold air and tall trees. Rhythm is everything.',
];
const DIFF_NOTES = ['A gentle start: rivals are slow in the corners.', 'Rivals give you room to learn.', 'A fair fight for most drivers.', 'Rivals push to the limit every lap.', 'Quicker than the car should go. Only for perfect laps.'];
const WX_NOTES = ['Dry all race.', 'Rain may arrive and clear during the race.', 'Wet from the start: wet tyres advised.'];
const TYRE_NOTES = ['Quickest, but wears fastest.', 'Balanced pace and life.', 'Slowest, lasts longest.', 'For a damp or drying track.', 'For a soaked track only.'];
const ASSIST_NOTES = {
  brake: 'Brakes for you before corners.',
  steer: 'Nudges the car towards the racing line.',
  abs: 'Stops the wheels locking under heavy braking.',
  tc: 'Stops wheelspin when you accelerate.',
  line: 'Shows the ideal line, coloured by speed.',
};
const PRESETS = [
  ['Rookie', { brake: true, steer: true, abs: true, tc: true, line: true }],
  ['Amateur', { brake: false, steer: false, abs: true, tc: true, line: true }],
  ['Pro', { brake: false, steer: false, abs: false, tc: false, line: false }],
];

// Sliders: [key, name, min, max, step, how to write the value, what it does]
const side = (a, b) => v => v ? `${v > 0 ? b : a} ${Math.abs(v)}` : 'Middle', pct = v => v + '%';
export const SETUP = [
  ['wing', 'Rear wing', -50, 50, 5, side('Low', 'High'), 'Low is faster on the straights, high grips more in the corners.'],
  ['bias', 'Brake balance', -50, 50, 5, side('Rear', 'Front'), 'Front stops harder but pushes wide, rear turns in on the brakes.'],
  ['bal', 'Aero balance', -50, 50, 5, side('Rear', 'Front'), 'Front turns in sharper but the back is looser, rear is calmer.'],
];
const CAR = [
  ['grip', 'Tyre grip', 70, 130, 5, pct, 'How well your tyres hold the road.'],
  ['down', 'Downforce', 50, 150, 5, pct, 'Grip that grows with speed.'],
  ['brake', 'Brakes', 60, 140, 5, pct, 'How hard your car stops.'],
];
const RACE = [
  ['damage', 'Damage', 0, 200, 10, v => v ? pct(v) : 'Off', 'Every car. Off: hits never break a car or end a race.'],
  ['wear', 'Tyre wear', 0, 300, 10, v => v ? pct(v) : 'Off', 'Every car. Higher means more pit stops.'],
  ['aggro', 'Rival aggression', 0, 200, 10, v => v < 40 ? 'Timid' : v <= 80 ? 'Careful' : v <= 120 ? 'Normal' : v <= 160 ? 'Bold' : 'Ruthless', 'How late rivals brake and how close they pass.'],
];
const PICTURE = [
  ['bright', 'Brightness', 60, 140, 5, pct], ['contrast', 'Contrast', 70, 130, 5, pct], ['sat', 'Colour', 0, 160, 5, pct],
  ['sunH', 'Sun height', 10, 80, 1, v => v + '°'], ['sunA', 'Sun direction', 0, 359, 1, v => v + '°'],
];
export function sliders(el, list, obj, done, locked = false) {
  el.innerHTML = ''; el.classList.add('sliders');
  for (const [k, name, min, max, st, txt, note] of list) {
    const row = document.createElement('label'); row.className = 'sl';
    row.innerHTML = `<b>${name}</b><output></output><input type="range" min="${min}" max="${max}" step="${st}">${note ? `<small>${note}</small>` : ''}`;
    const inp = row.querySelector('input'), out = row.querySelector('output');
    inp.value = obj[k]; inp.disabled = locked; out.textContent = txt(obj[k]);
    inp.oninput = () => { obj[k] = +inp.value; out.textContent = txt(obj[k]); done(k); };
    inp.onkeydown = e => { if (/^(Arrow|Home|End|Page)/.test(e.code)) e.stopPropagation(); };
    el.appendChild(row);
  }
}

export function initMenu(api) {
  const { opts, PATTERNS, TEAMS, TRACKS, TRACK_INFO, COMPS, DIFFS, WEATHERS, ASSISTS, LAPS, fullLaps, CAMS, DRIVERS } = api;
  const lapsOf = (n, ti = opts.track) => n || fullLaps(ti);          // 0 = full Grand Prix distance
  let step = -1;            // -1 main menu, 0..3 setup steps, 'opt' options

  // ── helpers ──
  function seg(el, items, get, set) {
    $(el).innerHTML = '';
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.innerHTML = it;
      if (get() === i) b.classList.add('on');
      b.onclick = () => { set(i); api.saveOpts(); render(); };
      $(el).appendChild(b);
    });
  }
  function drawTrack(cv, info, on) {
    const g = cv.getContext('2d'), W = cv.width = 240, H = cv.height = 180;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of info.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const k = Math.min((W - 30) / (x1 - x0), (H - 30) / (z1 - z0)), ox = (W - (x1 - x0) * k) / 2 - x0 * k, oz = (H - (z1 - z0) * k) / 2 - z0 * k;
    g.beginPath(); info.pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x * k + ox, z * k + oz)); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = on ? '#e10600' : 'rgba(255,255,255,.35)'; g.stroke();
    g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke();
    const [sx, sz] = info.pts[0]; g.fillStyle = '#fff'; g.fillRect(sx * k + ox - 2, sz * k + oz - 8, 4, 16);
  }
  const lapsFor = (i, ti) => { const n = lapsOf(LAPS[i], ti), t = LAPS[i] ? `${n} laps` : `Full distance, ${n} laps`; return opts.mode === 0 ? `${t} + sprint` : t; };

  // ── screens ──
  function renderTeam() {
    const t = TEAMS[opts.team];
    $('teamName').textContent = t.name;
    $('teamNum').textContent = t.num ?? '';
    $('teamStripe').style.background = `linear-gradient(90deg, ${t.primary} 0 60%, ${t.secondary} 60% 82%, ${t.accent} 82%)`;
    const dots = $('teamDots'); dots.innerHTML = '';
    TEAMS.forEach((tm, i) => {
      const b = document.createElement('button'); b.title = tm.name;
      b.ariaLabel = tm.name; b.innerHTML = `${teamLogo(tm.id)}<small>${CODES[tm.id]}</small>`;
      if (i === opts.team) b.classList.add('on');
      b.onclick = () => pickTeam(i);
      dots.appendChild(b);
    });
    document.documentElement.style.setProperty('--acc', t.primary);
    // the two drivers of the team: pick who drives your car
    const dp = $('driverPick'); dp.innerHTML = '';
    DRIVERS[t.id].forEach((d, i) => {
      const b = document.createElement('button');
      b.className = 'driver' + ((opts.driver | 0) === i ? ' on' : '');
      b.innerHTML = `<span class="helmet" style="background:linear-gradient(160deg, ${d.helmet[0]} 0 48%, ${d.helmet[1]} 48% 66%, ${d.helmet[0]} 66%)"><i style="background:${d.helmet[2]}"></i></span>`
        + `<span class="dTxt"><small>${d.code} · ${d.nat}</small><b>${d.first} <strong>${d.last.toUpperCase()}</strong></b></span>`;
      b.onclick = () => { opts.driver = i; api.saveOpts(); api.buildGrid(); render(); };
      dp.appendChild(b);
    });
  }
  function pickTeam(i) { opts.team = (i + TEAMS.length) % TEAMS.length; api.saveOpts(); api.buildGrid(); render(); }

  const roundTxt = i => { const k = (i - opts.track + TRACKS.length) % TRACKS.length + 1; return k <= opts.rounds ? `Round ${k}` : 'Not this season'; };
  function renderTrack() {
    const el = $('trackCards'); el.innerHTML = '';
    TRACKS.forEach((t, i) => {
      const b = document.createElement('button'), info = TRACK_INFO[i];
      b.className = 'card' + (i === opts.track ? ' on' : '');
      b.innerHTML = `<canvas></canvas><b>${t.name}</b><div class="meta"><span>${(info.len / 1000).toFixed(2)} km</span><span></span></div><p>${TRACK_NOTES[i] || ''}</p>`;
      b.querySelector('.meta span:last-child').textContent = opts.mode === 2 || opts.mode === 3 ? roundTxt(i) : `${lapsFor(LAPS.indexOf(opts.laps), i)}`;
      const rec = api.record(t.name);
      if (rec) { const q = document.createElement('div'); q.className = 'rec'; q.textContent = `Your record ${api.fmt(rec.t)}`; b.insertBefore(q, b.querySelector('p')); }
      if (opts.mode === 5) b.querySelector('.meta span:last-child').textContent = rec ? '' : 'No record yet';
      drawTrack(b.querySelector('canvas'), info, i === opts.track);
      b.onclick = () => { if (opts.track !== i) { opts.track = i; api.setTrack(i); api.buildGrid(); api.saveOpts(); } render(); };
      b.ondblclick = () => go(1);
      el.appendChild(b);
    });
  }

  function renderRace() {
    $('roundBox').classList.toggle('hidden', opts.mode !== 2 && opts.mode !== 3);
    for (const id of ['lapBoxM', 'rivalBox']) $(id).classList.toggle('hidden', opts.mode === 5);
    seg('roundChoices', ['5', '10', '20'], () => [5, 10, 20].indexOf(opts.rounds), i => { opts.rounds = [5, 10, 20][i]; });
    seg('lapChoices', LAPS.map(n => n ? String(n) : 'FULL'), () => LAPS.indexOf(opts.laps), i => { opts.laps = LAPS[i]; });
    const km = TRACK_INFO[opts.track].len * lapsOf(opts.laps) / 1000;
    $('lapNote').textContent = `${km.toFixed(1)} km · about ${Math.round(km / 3.3)} min` + (opts.mode === 0 ? ` · sprint ${opts.laps ? Math.max(1, Math.round(opts.laps / 3)) : Math.ceil(100000 / TRACK_INFO[opts.track].len)} laps` : '');
    seg('diffChoices', DIFFS.map(d => d.n), () => opts.diff, i => { opts.diff = i; });
    $('diffNote').textContent = DIFF_NOTES[opts.diff];
    seg('weatherChoices', WEATHERS, () => opts.weather, i => {
      opts.weather = i; api.setWeather();
      if (i === 2) opts.tyre = 4; else if (i === 0 && opts.tyre >= 3) opts.tyre = 1;
    });
    $('wxNote').textContent = opts.mode === 5 ? ['Laps count for the record.', 'Laps count for the record while it is dry.', 'Wet laps do not count for the record.'][opts.weather] : WX_NOTES[opts.weather];
    seg('tyreChoices', COMPS.map(c => `<i style="border-color:${c.col}"></i>${c.n}`), () => opts.tyre, i => { opts.tyre = i; });
    $('tyreNote').textContent = TYRE_NOTES[opts.tyre]; api.showTyre();
  }

  function renderAssist() {
    const cur = PRESETS.findIndex(([, a]) => ASSISTS.every(([k]) => a[k] === opts.assist[k]));
    seg('presetChoices', PRESETS.map(p => p[0]), () => cur, i => { Object.assign(opts.assist, PRESETS[i][1]); });
    const el = $('assistCards'); el.innerHTML = '';
    for (const [k, label] of ASSISTS) {
      const b = document.createElement('button');
      b.className = 'card toggle' + (opts.assist[k] ? ' on' : '');
      b.innerHTML = `<span class="sw"></span><b>${label}</b><p>${ASSIST_NOTES[k] || ''}</p>`;
      b.onclick = () => { opts.assist[k] = !opts.assist[k]; api.saveOpts(); render(); };
      el.appendChild(b);
    }
  }

  function renderOptions() {
    const set = f => i => { f(i); api.applyOptions(); };
    seg('gfxChoices', ['Low', 'Medium', 'High'], () => opts.gfx, set(i => { opts.gfx = i; }));
    seg('sndChoices', ['Off', 'On'], () => opts.sound, set(i => { opts.sound = i; }));
    seg('camChoices', CAMS.map(c => c[0] + c.slice(1).toLowerCase()), () => opts.cam, set(i => { opts.cam = i; }));
    seg('radioChoices', ['Off', 'Text', 'Voice'], () => opts.radio, set(i => { opts.radio = i; }));
    seg('ghostChoices', ['Off', 'On'], () => opts.ghost === false ? 0 : 1, set(i => { opts.ghost = i === 1; }));
    seg('unitChoices', ['km/h', 'mph'], () => opts.units, set(i => { opts.units = i; }));
    seg('buzzChoices', ['Off', 'On'], () => opts.buzz === false ? 0 : 1, set(i => { opts.buzz = i === 1; }));
    seg('touchChoices', ['Auto', 'On', 'Off'], () => opts.touch, set(i => { opts.touch = i; }));
    seg('steerChoices', ['Wheel', 'Buttons', 'Tilt'], () => opts.steerBy | 0, i => {
      if (i !== 2) { opts.steerBy = i; api.applyOptions(); return; }
      api.startTilt().then(ok => { opts.steerBy = ok ? 2 : opts.steerBy; $('steerNote').textContent = ok ? 'Hold the phone level and turn it like a wheel.' : 'This device did not allow motion sensors, so tilt is not available.'; api.applyOptions(); api.saveOpts(); render(); });
    });
    seg('wheelChoices', ['Smooth', 'Normal', 'Quick'], () => opts.wheel ?? 1, set(i => { opts.wheel = i; }));
    sliders($('picSliders'), PICTURE, opts.pic, () => { api.applyPicture(); api.saveOpts(); });
    seg('helpChoices', ['Off', 'On'], () => opts.help === false ? 0 : 1, set(i => { opts.help = i === 1; }));
  }

  // Tuning: car setup, your car and the race. Opened from the main menu or from the race settings (and goes back there).
  let tuneFrom = -1;
  function renderTune() {
    sliders($('tuSetup'), SETUP, opts.su, api.saveOpts); sliders($('tuCar'), CAR, opts.adv, api.saveOpts); sliders($('tuRace'), RACE, opts.adv, api.saveOpts);
    seg('tuSC', ['Off', 'On'], () => opts.adv.sc, i => { opts.adv.sc = i; }); seg('tuFail', ['Off', 'On'], () => opts.adv.fail, i => { opts.adv.fail = i; });
  }
  $('tuReset').onclick = () => { Object.assign(opts.su, api.TUNE0.su); Object.assign(opts.adv, api.TUNE0.adv); api.saveOpts(); render(); };
  $('picReset').onclick = () => { Object.assign(opts.pic, api.TUNE0.pic); api.applyPicture(); api.saveOpts(); render(); };
  for (const id of ['tuneBtn', 'tuneBtn2']) $(id).onclick = () => { tuneFrom = step; step = 'tune'; render(); };

  // My car: colours, pattern, name and number, with the car itself turning behind the panel
  const SWATCH = ['#e10600', '#ff7a00', '#ffd400', '#19b34a', '#00a7a0', '#1fa2ff', '#1436c9', '#6a2fd4', '#ff4fa0', '#ffffff', '#9aa1a8', '#111318'];
  const redo = () => { api.saveOpts(); api.buildGrid(); render(); };
  function renderMy() {
    const my = opts.my;
    seg('myOn', ['Team car', 'My car'], () => my.on ? 1 : 0, i => { my.on = i === 1; api.buildGrid(); });
    seg('myPat', PATTERNS, () => my.pat | 0, i => { my.pat = i; my.on = true; api.buildGrid(); });
    for (const k of ['c1', 'c2', 'c3']) {
      const el = $('my_' + k); el.innerHTML = '';
      for (const col of SWATCH) { const b = document.createElement('button'); b.style.background = col; b.ariaLabel = col; if (my[k] === col) b.className = 'on'; b.onclick = () => { my[k] = col; my.on = true; redo(); }; el.appendChild(b); }
    }
    seg('myArt', ['Off', 'On the sides', 'All over'], () => api.art.has() ? my.art | 0 : 0, i => { if (i && !api.art.has()) { $('artFile').click(); return; } my.art = i; my.on = true; api.buildGrid(); });
    $('artPick').textContent = api.art.has() ? 'CHANGE PICTURE' : 'CHOOSE A PICTURE'; $('artDel').classList.toggle('hidden', !api.art.has());
    for (const k of ['helmet', 'suit']) {
      const url = api.gear.get(k), im = $(k + 'Img');
      $(k + 'Pick').textContent = url ? 'CHANGE' : `${k.toUpperCase()} PICTURE`; $(k + 'Del').classList.toggle('hidden', !url); im.classList.toggle('hidden', !url); if (url) im.src = url; else im.removeAttribute('src');
    }
    $('myFirst').value = my.first; $('myLast').value = my.last; $('myNum').value = my.num;
  }
  const clean = (s, d) => s.replace(/[^\p{L} '\-]/gu, '').trim().slice(0, 12) || d;       // letters only: names are shown all over the game
  // A picture from the player's device, shrunk to px here. It never leaves this browser.
  function picture(id, px, set, added, removed) {
    const file = $(id + 'File'), note = $(id + 'Note'), own = note.textContent;
    $(id + 'Pick').onclick = () => file.click();
    $(id + 'Del').onclick = async () => { await set(null); note.textContent = own; removed(); redo(); };
    file.onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      const url = URL.createObjectURL(f);
      try {
        const im = new Image(); im.src = url; await im.decode();
        const k = Math.min(1, px / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        let out = c.toDataURL('image/webp', 0.85); if (out.length > 900000) out = c.toDataURL('image/jpeg', 0.8);
        await set(out); note.textContent = own;
      } catch (err) { note.textContent = err.message === 'full' ? 'This browser has no room to keep the picture: it lasts until you close the page.' : 'That file could not be read as a picture.'; if (err.message !== 'full') return; }
      finally { URL.revokeObjectURL(url); }
      added(); opts.my.on = true; redo();
    };
  }
  picture('art', 512, api.art.set, () => { opts.my.art ||= 1; }, () => { opts.my.art = 0; });
  for (const k of ['helmet', 'suit']) picture(k, 256, u => api.gear.set(k, u), () => {}, () => {});
  $('myFirst').onchange = e => { opts.my.first = clean(e.target.value, 'Your'); opts.my.on = true; redo(); };
  $('myLast').onchange = e => { opts.my.last = clean(e.target.value, 'Name'); opts.my.on = true; redo(); };
  $('myNum').onchange = e => { opts.my.num = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 7)); opts.my.on = true; redo(); };

  // Online duel: open a room or join one with its code, then wait in the room until the host starts
  let duelNote = '';
  function renderDuel() {
    const A = api.duel, d = A.d, net = d?.net, host = !!net?.host;
    $('duIn').classList.toggle('hidden', !!net); $('duRoom').classList.toggle('hidden', !net);
    $('duNote').textContent = d?.note || duelNote;
    const t = TEAMS[opts.team], me = opts.my.on ? opts.my : DRIVERS[t.id][opts.driver | 0];
    for (const el of document.querySelectorAll('.duMe')) { el.textContent = `${me.first} ${me.last} · ${opts.my.on ? 'My car' : t.name}`; el.style.borderColor = opts.my.on ? opts.my.c1 : t.chip; }
    $('nextBtn').classList.toggle('hidden', !host); $('nextBtn').textContent = 'START DUEL'; $('nextBtn').disabled = !(d?.mate && d.mateLobby);
    if (!net) return;
    $('duCode').textContent = host && !net.joined ? '····' : net.code; $('duShare').disabled = !net.joined;
    const m = d.mate; $('duMate').textContent = m ? `${m.driver.first} ${m.driver.last} · ${m.own ? 'Own car' : m.team.name}` : 'Waiting for the other driver…'; $('duMate').style.borderColor = m ? (m.own ? m.own.c1 : m.team.chip) : '#666';
    $('duWait').textContent = !net.joined ? 'Connecting…' : !m ? 'Send the code or the link to a friend.' : !d.mateLobby ? 'The other driver is still looking at the results.' : host ? 'Ready. You can start.' : 'The host starts the race.';
    const s = d.setup; $('duTrack').textContent = TRACKS[s.track].name; $('duPrev').disabled = $('duNext').disabled = !host;
    const pick = (el, items, vals, k) => { seg(el, items, () => vals.indexOf(s[k]), i => { if (host) A.set(k, vals[i]); }); $(el).querySelectorAll('button').forEach(b => { b.disabled = !host; }); };
    pick('duLaps', ['3 laps', '5 laps', '10 laps'], [3, 5, 10], 'laps'); pick('duWx', ['Dry', 'Wet'], [0, 2], 'wx');
  }
  if (api.duel) {
    const A = api.duel, join = () => { const c = A.cleanCode($('duInput').value); $('duInput').blur(); if (c.length < 4) { duelNote = 'The code has four letters.'; renderDuel(); } else { duelNote = ''; A.open(c); } };
    $('duelBtn').classList.remove('hidden'); $('duelBtn').onclick = () => { duelNote = ''; step = 'duel'; render(); };
    $('duCreate').onclick = () => { duelNote = ''; A.open(null); }; $('duJoin').onclick = join;
    $('duInput').oninput = e => { e.target.value = A.cleanCode(e.target.value); }; $('duInput').onkeydown = e => { if (e.key === 'Enter') join(); };
    const tr = k => () => { if (A.d) A.set('track', (A.d.setup.track + k + TRACKS.length) % TRACKS.length); render(); };
    $('duPrev').onclick = tr(-1); $('duNext').onclick = tr(1);
    const car = k => () => { opts.my.on = false; pickTeam(opts.team + k); if (A.d) A.hi(); render(); };
    document.querySelectorAll('.duCarP').forEach(b => { b.onclick = car(-1); }); document.querySelectorAll('.duCarN').forEach(b => { b.onclick = car(1); });
    $('duShare').onclick = async () => {
      const url = A.link(), say = t => { $('duShare').textContent = t; setTimeout(() => { $('duShare').textContent = 'SHARE LINK'; }, 2000); };
      try { if (navigator.share) await navigator.share({ title: 'Grand Prix Racing duel', text: `Race me! Code ${A.d.net.code}`, url }); else { await navigator.clipboard.writeText(url); say('LINK COPIED'); } }
      catch (e) { if (e.name !== 'AbortError') say(`CODE ${A.d?.net?.code || ''}`); }
    };
  }

  function renderSummary() {
    const t = TEAMS[opts.team], d = opts.my.on ? opts.my : DRIVERS[t.id][opts.driver | 0], bits = [`${d.first[0]}. ${d.last} · ${t.name}`, TRACKS[opts.track].name];
    if (step >= 2 && opts.mode === 5) bits.push(WEATHERS[opts.weather], COMPS[opts.tyre].n); else if (step >= 2) bits.push(opts.laps ? `${opts.laps} laps` : `Full distance (${lapsOf(0)} laps)`, DIFFS[opts.diff].n, WEATHERS[opts.weather], COMPS[opts.tyre].n);
    $('summary').innerHTML = bits.map(b => `<span>${b}</span>`).join('');
  }

  function render() {
    const setup = typeof step === 'number' && step >= 0;
    $('scrMain').classList.toggle('hidden', step !== -1);
    $('scrOptions').classList.toggle('hidden', step !== 'opt');
    $('scrDuel').classList.toggle('hidden', step !== 'duel'); $('nextBtn').classList.remove('hidden'); $('nextBtn').disabled = false;
    $('scrMy').classList.toggle('hidden', step !== 'my'); $('scrTune').classList.toggle('hidden', step !== 'tune');
    STEPS.forEach((s, i) => $(s.id).classList.toggle('hidden', step !== i));
    $('mHead').classList.toggle('hidden', step === -1);
    $('mFoot').classList.toggle('hidden', step === -1);
    $('menu').classList.toggle('dim', step !== -1 && step !== 0 && step !== 'my');
    api.setSide(step === 'my');
    api.setDim(step !== -1 && step !== 0 && step !== 'my');
    if (step === 'duel') { $('mMode').textContent = 'ONLINE'; $('mStep').textContent = 'DUEL'; $('crumbs').innerHTML = ''; $('summary').innerHTML = ''; renderDuel(); return; }
    if (step === 'tune') { $('mMode').textContent = 'YOUR RULES'; $('mStep').textContent = 'TUNING'; $('crumbs').innerHTML = ''; $('summary').innerHTML = ''; $('nextBtn').textContent = 'DONE'; renderTune(); return; }
    if (step === 'my') { $('mMode').textContent = 'YOUR DESIGN'; $('mStep').textContent = 'MY CAR'; $('crumbs').innerHTML = ''; $('summary').innerHTML = ''; $('nextBtn').textContent = 'DONE'; renderMy(); return; }
    if (step === 'opt') {
      $('mMode').textContent = 'SETTINGS'; $('mStep').textContent = 'OPTIONS';
      $('crumbs').innerHTML = ''; $('summary').innerHTML = ''; $('nextBtn').textContent = 'DONE';
      renderOptions(); return;
    }
    if (!setup) return;
    $('mMode').textContent = MODES[opts.mode];
    $('mStep').textContent = STEPS[step].title;
    $('crumbs').innerHTML = STEPS.map((s, i) => `<li data-i="${i}" class="${i === step ? 'on' : i < step ? 'done' : ''}">${i + 1} ${s.crumb}</li>`).join('');
    $('crumbs').querySelectorAll('li').forEach(li => { li.onclick = () => { const i = +li.dataset.i; if (i <= step) { step = i; render(); } }; });
    $('nextBtn').textContent = step === STEPS.length - 1 ? (opts.mode === 0 ? 'START WEEKEND' : opts.mode === 2 ? 'START SEASON' : opts.mode === 3 ? 'START CAREER' : opts.mode === 4 ? 'WATCH RACE' : opts.mode === 5 ? 'START LAPS' : 'START RACE') : 'NEXT ›';
    [renderTeam, renderTrack, renderRace, renderAssist][step]();
    renderSummary();
  }

  function go(d) {
    if (step === 'tune') { document.activeElement?.blur?.(); step = tuneFrom; render(); return; }
    if (step === 'duel') { if (d > 0) { if (!$('nextBtn').disabled && !$('nextBtn').classList.contains('hidden')) api.duel.start(); return; } duelNote = ''; if (api.duel.d) api.duel.leave(); else step = -1; render(); return; }
    if (step === 'opt' || step === 'my') { document.activeElement?.blur?.(); step = -1; render(); return; }
    const n = step + d;
    if (n < 0) step = -1;
    else if (n >= STEPS.length) { api.start(); return; }
    else step = n;
    render();
  }

  // ── wiring ──
  document.querySelectorAll('#scrMain .tile[data-mode]').forEach(b => {
    b.onclick = () => { opts.mode = +b.dataset.mode; step = 0; render(); };
  });
  $('myBtn').onclick = () => { step = 'my'; render(); };
  $('outBtn').onclick = () => api.account.logout();
  $('optBtn').onclick = () => { step = 'opt'; render(); };
  $('backBtn').onclick = () => go(-1);
  $('nextBtn').onclick = () => go(1);
  $('teamPrev').onclick = () => pickTeam(opts.team - 1);
  $('teamNext').onclick = () => pickTeam(opts.team + 1);
  addEventListener('keydown', e => {
    if ($('menu').classList.contains('hidden') || e.target.tagName === 'INPUT') return;
    if (e.code === 'Escape' || e.code === 'Backspace') { if (step !== -1) { e.preventDefault(); go(-1); } }
    else if (e.code === 'Enter' && step !== -1) { e.preventDefault(); go(1); }
    else if (step === 0 && (e.code === 'ArrowLeft' || e.code === 'KeyA')) pickTeam(opts.team - 1);
    else if (step === 0 && (e.code === 'ArrowRight' || e.code === 'KeyD')) pickTeam(opts.team + 1);
  });

  return {
    // the duel page: redraw it, or (show) go to it, with a message and a code to join
    duel(show, note, code) {
      if (show) { step = 'duel'; duelNote = note || ''; if (code) $('duInput').value = code; render(); } else if (step === 'duel') render();
    },
    open() {
      // a track saved from an earlier visit may differ from the one built at load
      step = -1; render();
    },
  };
}
